"""Hugging Face Jobs provider tests against a fake huggingface_hub client.

The fake records SDK calls and, on run_uv_job, simulates the remote
bootstrap: it reads the uploaded bundle, derives the model output tree
(same md5(source+name) id as the real entrypoint), and serves it through
snapshot_download — so the orchestrator end-to-end test exercises the
real provider code and the real workload builder without the network.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import zipfile
from pathlib import Path
from types import SimpleNamespace

import pytest

from src.db.repositories import ProviderConfigRepository
from src.remote.lifecycle import JobStatus
from src.remote.orchestrator import RemoteTrainingRequest
from src.remote.provider import RemoteJobSnapshot
from src.remote.providers.huggingface import (
    DEFAULT_FLAVOR,
    HuggingFaceProvider,
    HuggingFaceProviderError,
    ProviderTokenMissingError,
    register_huggingface_provider,
)
from src.remote.registry import clear_providers, get_provider, register_provider

# -- fakes ---------------------------------------------------------------------


class FakeStatus:
    def __init__(self, stage, message=None):
        self.stage = stage
        self.message = message


class FakeJobInfo:
    def __init__(self, job_id, status):
        self.id = job_id
        self.status = status


class FakeHuggingFaceApi:
    """Records SDK calls; simulates the job output from the uploaded bundle."""

    def __init__(self, output_root: Path, *, stage="COMPLETED", message=None):
        self.output_root = output_root
        self.stage = stage
        self.message = message
        self.logs = ["hf log line\n"]
        self.created_repos: list[str] = []
        self.uploads: dict[str, Path] = {}
        self.repo_files: dict[str, Path] = {}
        self.run_calls: list[dict] = []
        self.cancelled: list[str] = []
        self._next = 1

    def whoami(self):
        return {"name": "tamtest"}

    def create_repo(self, repo_id, repo_type=None, private=None, exist_ok=None):
        self.created_repos.append(repo_id)

    def upload_file(self, *, path_or_fileobj, path_in_repo, repo_id, repo_type=None):
        self.uploads[path_in_repo] = Path(path_or_fileobj)

    def run_uv_job(self, script, *, flavor=None, timeout=None, name=None, labels=None, secrets=None):
        self.run_calls.append(
            {
                "script": script,
                "flavor": flavor,
                "timeout": timeout,
                "name": name,
                "labels": labels,
                "secrets": secrets,
            }
        )
        external_id = f"hfjob-{self._next}"
        self._next += 1
        if self.stage == "COMPLETED":
            self._simulate_job_output((labels or {}).get("tam_job_id"))
        return FakeJobInfo(external_id, FakeStatus(self.stage, self.message))

    def inspect_job(self, *, job_id):
        return FakeJobInfo(job_id, FakeStatus(self.stage, self.message))

    def fetch_job_logs(self, *, job_id):
        return list(self.logs)

    def cancel_job(self, *, job_id):
        self.cancelled.append(job_id)

    def list_jobs_hardware(self):
        return [
            SimpleNamespace(
                name="cpu-basic", pretty_name="CPU basic", cpu="4", ram="16GB",
                accelerator=None, unit_cost_usd=0.001, unit_label="minute",
            ),
            SimpleNamespace(
                name="t4-small", pretty_name="GPU T4 small", cpu="8", ram="32GB",
                accelerator="nvidia-t4", unit_cost_usd=0.02, unit_label="minute",
            ),
        ]

    def snapshot_download(self, *, repo_id, repo_type=None, allow_patterns=None, local_dir=None):
        import fnmatch

        local_dir = Path(local_dir)
        for path, source_file in {**self.uploads, **self.repo_files}.items():
            if allow_patterns and not any(fnmatch.fnmatch(path, p) for p in allow_patterns):
                continue
            target = local_dir / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source_file, target)

    def _simulate_job_output(self, tam_job_id: str) -> None:
        """Build the output tree the real bootstrap would push, from the bundle."""
        bundle_zip = self.uploads.get(f"jobs/{tam_job_id}/workload.zip")
        if bundle_zip is None:
            return  # standalone submit test — nothing uploaded yet
        with zipfile.ZipFile(bundle_zip) as zf:
            config = json.loads(zf.read("workload/config.json"))
        dataset_cfg = config["dataset"]
        source = dataset_cfg["source"]
        name = dataset_cfg.get("name") or Path(source).stem
        model_id = hashlib.md5(f"{source}{name}".encode()).hexdigest()[:12]

        output_dir = self.output_root / f"jobs/{tam_job_id}/output"
        model_dir = output_dir / "tam_home" / "models" / model_id
        model_dir.mkdir(parents=True)
        (model_dir / "model.pt").write_bytes(b"simulated weights")
        (model_dir / "metadata.json").write_text(
            json.dumps(
                {
                    "dataset_id": model_id,
                    "dataset_name": name,
                    "task_type": "classification",
                    "model_class": "TabularClassifier",
                    "init_mode": config["training"].get("init_mode", "scratch"),
                }
            )
        )
        result = output_dir / "result.json"
        result.write_text(
            json.dumps(
                {
                    "status": "completed",
                    "dataset_id": model_id,
                    "model_id": model_id,
                    "model_path": f"output/tam_home/models/{model_id}",
                }
            )
        )
        for file in (result, model_dir / "metadata.json", model_dir / "model.pt"):
            self.repo_files[f"jobs/{tam_job_id}/output/{file.relative_to(output_dir)}"] = file


# -- fixtures and helpers --------------------------------------------------------


def _write_csv(path: Path) -> Path:
    lines = ["size_cm,weight_g,color_score,label"]
    for i in range(20):
        label = "apple" if i % 2 == 0 else "banana"
        lines.append(f"{6 + i * 0.1:.2f},{170 + i},{0.7 + (i % 3) * 0.02:.2f},{label}")
    path.write_text("\n".join(lines) + "\n")
    return path


def _make_wheel(base: Path) -> Path:
    wheel = base / "trainamodel-0.1.0-py3-none-any.whl"
    wheel.write_bytes(b"placeholder wheel")
    return wheel


def _config(tmp_path: Path, **provider_config) -> dict:
    """A job config shaped like the orchestrator builds it."""
    csv = _write_csv(tmp_path / "data.csv")
    config = {
        "dataset_id": "hf_ds",
        "provider": "huggingface",
        "name": "HF Remote",
        "epochs": 1,
        "batch_size": 8,
        "task": "classification",
        "init_mode": "scratch",
        "provider_config": {
            "flavor": DEFAULT_FLAVOR,
            "workload_repo": "tamtest/tam-workloads",
            **provider_config,
        },
        "dataset": {
            "id": "hf_ds",
            "name": "HF Remote",
            "source_path": str(csv),
            "task_type": "classification",
            "data_type": "tabular",
            "target_column": None,
        },
    }
    return config


def _snapshot(config: dict, job_id: str = "job123", external_id: str = "hfjob-1"):
    return RemoteJobSnapshot(
        id=job_id, provider="huggingface", external_id=external_id,
        status="submitted", model_id="hf_ds", config=config,
    )


@pytest.fixture
def hf(tmp_path):
    fake = FakeHuggingFaceApi(tmp_path / "fake-repo")
    provider = HuggingFaceProvider(api=fake, jobs_dir=tmp_path / "jobs")
    register_provider(provider)
    yield fake
    clear_providers()


@pytest.fixture
def no_token(tmp_path, monkeypatch):
    """No token from any source: no env var, empty secrets dir, no hf CLI token."""
    from src.common import secrets

    monkeypatch.setattr(secrets, "SECRETS_DIR", tmp_path / "secrets")
    monkeypatch.delenv("HF_TOKEN", raising=False)
    monkeypatch.setattr("huggingface_hub.get_token", lambda: None)


class TestValidateConfig:
    def test_defaults(self):
        provider = HuggingFaceProvider(api=object())
        assert provider.validate_config({}) == {"flavor": DEFAULT_FLAVOR}

    def test_request_hardware_overrides_flavor(self):
        provider = HuggingFaceProvider(api=object())
        assert provider.validate_config({"flavor": "t4-small", "hardware": "a100-large"}) == {
            "flavor": "a100-large",
        }

    def test_passthrough_keys(self):
        provider = HuggingFaceProvider(api=object())
        validated = provider.validate_config(
            {"flavor": "t4-small", "workload_repo": "org/tam", "namespace": "org", "wheel": "/w/x.whl"}
        )
        assert validated == {
            "flavor": "t4-small",
            "workload_repo": "org/tam",
            "namespace": "org",
            "wheel": "/w/x.whl",
        }

    @pytest.mark.parametrize("key", ["token", "hf_token", "secret", "password", "api_key"])
    def test_rejects_credential_keys(self, key):
        provider = HuggingFaceProvider(api=object())
        with pytest.raises(ValueError, match="HF_TOKEN"):
            provider.validate_config({key: "nope"})

    def test_supports_every_operation(self):
        provider = HuggingFaceProvider(api=object())
        assert provider.name == "huggingface"
        assert provider.supports("cancel") and provider.supports("get_logs")
        assert provider.supports("retrieve_artifacts")


class TestListHardware:
    def test_maps_hardware_infos(self, hf):
        hardware = HuggingFaceProvider(api=hf).list_hardware()
        assert [h["name"] for h in hardware] == ["cpu-basic", "t4-small"]
        assert hardware[1]["accelerator"] == "nvidia-t4"
        assert hardware[0]["pretty_name"] == "CPU basic"


class TestPrepare:
    def test_builds_and_uploads_bundle(self, hf, tmp_path):
        wheel = _make_wheel(tmp_path)
        provider = HuggingFaceProvider(api=hf, jobs_dir=tmp_path / "jobs")
        config = _config(tmp_path, wheel=str(wheel))
        workload = provider.prepare(_snapshot(config))

        assert workload["repo_id"] == "tamtest/tam-workloads"
        assert workload["bundle_path"] == "jobs/job123/workload.zip"
        assert workload["output_path"] == "jobs/job123/output"
        assert workload["flavor"] == DEFAULT_FLAVOR
        assert hf.created_repos == ["tamtest/tam-workloads"]
        assert set(hf.uploads) == {"jobs/job123/workload.zip"}

        # the bundle was built through the real workload machinery
        bundle_dir = tmp_path / "jobs" / "job123" / "workload"
        bundle_config = json.loads((bundle_dir / "config.json").read_text())
        assert bundle_config["dataset"]["source"] == config["dataset"]["source_path"]
        assert (bundle_dir / "entrypoint.py").is_file()
        assert (bundle_dir / "dataset/payload/data.csv").is_file()

    def test_default_repo_from_whoami(self, hf, tmp_path):
        wheel = _make_wheel(tmp_path)
        provider = HuggingFaceProvider(api=hf, jobs_dir=tmp_path / "jobs")
        config = _config(tmp_path, wheel=str(wheel))
        config["provider_config"].pop("workload_repo")
        workload = provider.prepare(_snapshot(config))
        assert workload["repo_id"] == "tamtest/tam-workloads"

    def test_configured_wheel_missing_raises(self, hf, tmp_path):
        provider = HuggingFaceProvider(api=hf, jobs_dir=tmp_path / "jobs")
        config = _config(tmp_path, wheel=str(tmp_path / "missing.whl"))
        with pytest.raises(HuggingFaceProviderError, match="wheel not found"):
            provider.prepare(_snapshot(config))

    def test_wheel_discovery_in_dist(self, hf, tmp_path, monkeypatch):
        dist = tmp_path / "dist"
        dist.mkdir()
        old = dist / "trainamodel-0.1.0-py3-none-any.whl"
        old.write_bytes(b"old")
        new = dist / "trainamodel-0.2.0-py3-none-any.whl"
        new.write_bytes(b"new")
        monkeypatch.chdir(tmp_path)

        provider = HuggingFaceProvider(api=hf, jobs_dir=tmp_path / "jobs")
        config = _config(tmp_path)
        workload = provider.prepare(_snapshot(config))
        assert (workload["bundle_dir"] / "trainamodel-0.2.0-py3-none-any.whl").is_file()

    def test_no_wheel_anywhere_raises(self, hf, tmp_path, monkeypatch):
        monkeypatch.chdir(tmp_path)
        provider = HuggingFaceProvider(api=hf, jobs_dir=tmp_path / "jobs")
        config = _config(tmp_path)
        with pytest.raises(HuggingFaceProviderError, match="uv build"):
            provider.prepare(_snapshot(config))


class TestSubmit:
    def test_runs_uv_job_with_generated_bootstrap(self, hf, tmp_path, monkeypatch):
        monkeypatch.setenv("HF_TOKEN", "hf-secret-token-value")
        provider = HuggingFaceProvider(api=hf, jobs_dir=tmp_path / "jobs")
        workload = {"repo_id": "tamtest/tam-workloads", "bundle_path": "jobs/job123/workload.zip",
                    "output_path": "jobs/job123/output", "flavor": "t4-small"}
        config = _config(tmp_path)
        config["timeout_seconds"] = 300

        external_id = provider.submit(_snapshot(config), workload)
        assert external_id == "hfjob-1"

        call = hf.run_calls[0]
        assert call["flavor"] == "t4-small"
        assert call["timeout"] == 300
        assert call["name"] == "tam-job123"
        assert call["labels"] == {"tam_job_id": "job123"}
        assert call["secrets"] == {"HF_TOKEN": "hf-secret-token-value"}

        script = Path(call["script"]).read_text()
        assert "'tamtest/tam-workloads'" in script
        assert "'jobs/job123/workload.zip'" in script
        # security: the token never lands in the generated script
        assert "hf-secret-token-value" not in script

    def test_missing_token_without_injected_api_raises(self, tmp_path, monkeypatch, no_token):
        provider = HuggingFaceProvider(jobs_dir=tmp_path / "jobs")
        config = _config(tmp_path)
        workload = {"repo_id": "r", "bundle_path": "b", "output_path": "o", "flavor": DEFAULT_FLAVOR}
        with pytest.raises(ProviderTokenMissingError, match="Studio Settings"):
            provider.submit(_snapshot(config), workload)

    def test_settings_file_token_resolves_without_env(self, tmp_path, monkeypatch, no_token):
        from src.common.secrets import save_secret

        save_secret("hf_token", "hf_settingsfile12345")
        provider = HuggingFaceProvider(jobs_dir=tmp_path / "jobs")
        assert provider._client().token == "hf_settingsfile12345"


class TestGetStatus:
    @pytest.mark.parametrize(
        ("stage", "message", "expected"),
        [
            ("SCHEDULING", None, JobStatus.SUBMITTED),
            ("RUNNING", None, JobStatus.RUNNING),
            ("COMPLETED", None, JobStatus.COMPLETED),
            ("CANCELED", None, JobStatus.CANCELLED),
            ("DELETED", None, JobStatus.CANCELLED),
            ("ERROR", "something broke", JobStatus.FAILED),
            ("ERROR", "Job timeout: exceeded", JobStatus.TIMED_OUT),
        ],
    )
    def test_maps_stages(self, tmp_path, stage, message, expected):
        fake = FakeHuggingFaceApi(tmp_path, stage=stage, message=message)
        provider = HuggingFaceProvider(api=fake)
        assert provider.get_status(_snapshot(_config(tmp_path))) is expected

    def test_unknown_stage_raises(self, tmp_path):
        fake = FakeHuggingFaceApi(tmp_path, stage="SOMETHING_NEW")
        provider = HuggingFaceProvider(api=fake)
        with pytest.raises(HuggingFaceProviderError, match="SOMETHING_NEW"):
            provider.get_status(_snapshot(_config(tmp_path)))


class TestLogsAndCancel:
    def test_get_logs_joins_chunks(self, tmp_path):
        fake = FakeHuggingFaceApi(tmp_path)
        provider = HuggingFaceProvider(api=fake)
        assert provider.get_logs(_snapshot(_config(tmp_path))) == "hf log line\n"

    def test_cancel_calls_sdk(self, tmp_path):
        fake = FakeHuggingFaceApi(tmp_path)
        provider = HuggingFaceProvider(api=fake)
        provider.cancel(_snapshot(_config(tmp_path)))
        assert fake.cancelled == ["hfjob-1"]


class TestRetrieveArtifacts:
    def _seed_repo(self, fake: FakeHuggingFaceApi, tam_job_id: str, *, with_result=True):
        output = fake.output_root / f"jobs/{tam_job_id}/output/tam_home/models/abc123"
        output.mkdir(parents=True)
        (output / "metadata.json").write_text('{"dataset_id": "abc123"}')
        (output / "model.pt").write_bytes(b"weights")
        fake.repo_files[f"jobs/{tam_job_id}/output/tam_home/models/abc123/metadata.json"] = output / "metadata.json"
        fake.repo_files[f"jobs/{tam_job_id}/output/tam_home/models/abc123/model.pt"] = output / "model.pt"
        if with_result:
            result = fake.output_root / f"jobs/{tam_job_id}/output/result.json"
            result.parent.mkdir(parents=True, exist_ok=True)
            result.write_text(json.dumps({"model_id": "abc123"}))
            fake.repo_files[f"jobs/{tam_job_id}/output/result.json"] = result

    def test_returns_model_dir(self, tmp_path):
        fake = FakeHuggingFaceApi(tmp_path)
        self._seed_repo(fake, "job123")
        provider = HuggingFaceProvider(api=fake)
        model_dir = provider.retrieve_artifacts(_snapshot(_config(tmp_path)), tmp_path / "artifacts")
        assert (model_dir / "metadata.json").is_file()
        assert model_dir == tmp_path / "artifacts" / "jobs/job123/output/tam_home/models/abc123"

    def test_missing_result_json_raises(self, tmp_path):
        fake = FakeHuggingFaceApi(tmp_path)
        self._seed_repo(fake, "job123", with_result=False)
        provider = HuggingFaceProvider(api=fake)
        with pytest.raises(HuggingFaceProviderError, match="result.json"):
            provider.retrieve_artifacts(_snapshot(_config(tmp_path)), tmp_path / "artifacts")

    def test_missing_metadata_json_raises(self, tmp_path):
        fake = FakeHuggingFaceApi(tmp_path)
        self._seed_repo(fake, "job123")
        fake.repo_files.pop("jobs/job123/output/tam_home/models/abc123/metadata.json")
        provider = HuggingFaceProvider(api=fake)
        with pytest.raises(HuggingFaceProviderError, match="metadata.json"):
            provider.retrieve_artifacts(_snapshot(_config(tmp_path)), tmp_path / "artifacts")


class TestRegistration:
    def test_register_huggingface_provider(self, monkeypatch):
        monkeypatch.delenv("HF_TOKEN", raising=False)
        clear_providers()
        register_huggingface_provider()
        assert get_provider("huggingface") is not None
        clear_providers()


class TestOrchestratorIntegration:
    def test_remote_training_end_to_end(self, orchestrator, hf, session_factory, wait, tmp_path, monkeypatch):
        """submit_training through the HF provider: bundle built and uploaded,
        uv job submitted with the token as a secret, simulated output fetched
        and registered like a local model."""
        monkeypatch.setenv("HF_TOKEN", "hf-secret-token-value")

        dataset_dir = tmp_path / "datasets"
        dataset_id = "hf_ds"
        dataset_dir_dataset = dataset_dir / dataset_id
        dataset_dir_dataset.mkdir(parents=True, exist_ok=True)
        csv = _write_csv(dataset_dir_dataset / "data.csv")
        (dataset_dir_dataset / "metadata.json").write_text(
            json.dumps(
                {
                    "id": dataset_id,
                    "name": "HF Remote",
                    "source_path": str(csv),
                    "data_type": "tabular",
                    "task_type": "classification",
                    "num_rows": 20,
                    "size_bytes": csv.stat().st_size,
                    "columns": [{"name": "label"}],
                    "created_at": "2026-01-01T00:00:00",
                }
            )
        )
        wheel = _make_wheel(tmp_path)
        with session_factory() as session:
            ProviderConfigRepository(session).upsert(
                "huggingface", settings={"wheel": str(wheel), "workload_repo": "tamtest/tam-workloads"}
            )
            session.commit()

        job = orchestrator.submit_training(
            RemoteTrainingRequest(
                dataset_id=dataset_id, provider="huggingface", name="HF Remote",
                epochs=1, batch_size=8, task="classification", timeout_seconds=300,
            )
        )
        final = wait(orchestrator, job["id"])
        assert final["status"] == "completed", final
        assert final["external_id"] == "hfjob-1"
        assert final["result"]["model_id"] == dataset_id

        # the model registered through ModelService, local layout
        metadata = orchestrator._models.get(dataset_id)
        assert metadata["dataset_name"] == "HF Remote"
        assert (orchestrator._models_dir / dataset_id / "metadata.json").is_file()
        assert (orchestrator._models_dir / dataset_id / "model.pt").is_file()

        # the provider drove the contract end to end
        assert hf.created_repos == ["tamtest/tam-workloads"]
        assert set(hf.uploads) == {f"jobs/{job['id']}/workload.zip"}
        call = hf.run_calls[0]
        assert call["secrets"] == {"HF_TOKEN": "hf-secret-token-value"}
        assert call["labels"] == {"tam_job_id": job["id"]}
        assert call["timeout"] == 300
        script = Path(call["script"]).read_text()
        assert "hf-secret-token-value" not in script

        # the uploaded bundle carries the real config, no credentials
        with zipfile.ZipFile(hf.uploads[f"jobs/{job['id']}/workload.zip"]) as zf:
            names = zf.namelist()
            bundle_config = json.loads(zf.read("workload/config.json"))
        assert "workload/entrypoint.py" in names
        assert any(n.endswith("requirements.txt") for n in names)
        assert "hf-secret-token-value" not in json.dumps(bundle_config)
        assert bundle_config["dataset"]["source"] == str(csv)

        # logs fetched from the provider land on the filesystem
        assert orchestrator.get_job_logs(job["id"]) == "hf log line\n"
