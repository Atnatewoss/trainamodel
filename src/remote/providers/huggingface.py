"""Hugging Face Jobs provider.

Adapts Hugging Face Jobs (huggingface_hub's experimental Jobs API) to
TAM's provider contract. The workload is packaged by src/remote/workload.py
and executed by src/remote/entrypoint.py — this module contains no
training logic and no second packaging path.

Mechanics:

- prepare(): builds the workload bundle with the existing builder and
  uploads the zip to a private Hub dataset repo (default
  ``{namespace}/tam-workloads``), under ``jobs/{job_id}/workload.zip``.
- submit(): runs a generated uv bootstrap script as a Job. The job
  downloads the bundle with the HF_TOKEN secret (credentials never travel
  in the bundle, the persisted provider config, or logs), installs the
  TAM wheel plus the bundle's per-task requirements with uv, runs the
  existing entrypoint, and pushes ``output/`` back to the workload repo.
- get_status(): maps JobStage onto TAM's lifecycle (SCHEDULING ->
  SUBMITTED, RUNNING -> RUNNING, COMPLETED, ERROR -> FAILED with
  "timeout" messages mapped to TIMED_OUT, CANCELED/DELETED -> CANCELLED).
- retrieve_artifacts(): downloads the pushed output tree and returns the
  model directory (the model id is read from the run's result.json, since
  a request without a name override trains under the stem-derived id
  exactly like local training).

Requirements: ``pip install "trainamodel[integrations]"`` (huggingface_hub)
and the ``HF_TOKEN`` environment variable with a token that can create
repos and run Jobs. Job compute is billed to the account.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

from src.common.config import REMOTE_JOBS_DIR
from src.common.secrets import get_secret
from src.remote.lifecycle import JobStatus
from src.remote.provider import PROVIDER_OPERATIONS, RemoteExecutionProvider, RemoteJobSnapshot
from src.remote.workload import build_workload

PROVIDER_NAME = "huggingface"
DEFAULT_FLAVOR = "cpu-basic"
DEFAULT_REPO_SUFFIX = "tam-workloads"
TOKEN_ENV = "HF_TOKEN"
TOKEN_SECRET = "hf_token"

# Keys that must never appear in persisted provider settings.
_CREDENTIAL_KEYS = ("token", "hf_token", "secret", "password", "api_key", "apikey")

_BOOTSTRAP_TEMPLATE = '''# /// script
# dependencies = ["huggingface_hub"]
# ///
"""TAM remote bootstrap — generated per job by the Hugging Face provider.

Downloads the workload bundle, installs the TAM wheel and the bundle's
task requirements, runs the existing workload entrypoint, then pushes the
outputs back to the workload repo. Credentials arrive via the HF_TOKEN
secret env var, never inside the bundle.
"""

import os
import subprocess
import sys
import zipfile
from pathlib import Path

REPO_ID = {repo_id!r}
REPO_TYPE = "dataset"
BUNDLE_PATH = {bundle_path!r}
JOB_ID = {job_id!r}


def main() -> int:
    from huggingface_hub import hf_hub_download, upload_folder

    token = os.environ.get("HF_TOKEN")
    bundle_zip = hf_hub_download(
        repo_id=REPO_ID, repo_type=REPO_TYPE, filename=BUNDLE_PATH, token=token
    )
    workdir = Path("/tmp/tam-workload")
    workdir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(bundle_zip) as zf:
        # shortcut: the zip is built by TAM and fetched authenticated from its
        # private repo; upgrade to shared validation if bundles become untrusted
        zf.extractall(workdir)
    bundle = workdir / "workload"

    wheel = next(bundle.glob("*.whl"))
    subprocess.run(
        ["uv", "pip", "install", "--python", sys.executable, "--no-deps", str(wheel)],
        check=True,
    )
    subprocess.run(
        ["uv", "pip", "install", "--python", sys.executable, "-r", str(bundle / "requirements.txt")],
        check=True,
    )

    completed = subprocess.run(
        [sys.executable, str(bundle / "entrypoint.py"), str(bundle)], cwd=str(bundle)
    )

    # Push outputs even on failure: error.txt and logs.txt are how TAM reports
    # what happened inside the job.
    upload_folder(
        repo_id=REPO_ID,
        repo_type=REPO_TYPE,
        folder_path=str(bundle / "output"),
        path_in_repo=f"jobs/{{JOB_ID}}/output",
        token=token,
    )
    return completed.returncode


if __name__ == "__main__":
    sys.exit(main())
'''


class HuggingFaceProviderError(Exception):
    """Base class for Hugging Face provider errors."""


class ProviderTokenMissingError(HuggingFaceProviderError):
    """Raised when the HF_TOKEN environment variable is not set."""


def _stage_value(stage) -> str:
    return str(getattr(stage, "value", stage)).upper()


def _token_sources():
    """Credential resolution order: env var, Studio Settings, hf CLI."""
    yield "env", os.environ.get(TOKEN_ENV)
    yield "settings", get_secret(TOKEN_SECRET)
    try:
        from huggingface_hub import get_token

        yield "huggingface-cli", get_token()
    except ImportError:
        pass


def resolve_hf_token() -> str | None:
    for _, token in _token_sources():
        if token:
            return token.strip()
    return None


def hf_token_status() -> dict:
    """Which source currently provides the token (never the value)."""
    for source, token in _token_sources():
        if token:
            return {"configured": True, "source": source}
    return {"configured": False, "source": None}


class HuggingFaceProvider(RemoteExecutionProvider):
    """Hugging Face Jobs adapter; supports every provider operation."""

    name = PROVIDER_NAME
    capabilities = frozenset(PROVIDER_OPERATIONS)

    def __init__(self, *, api=None, jobs_dir: Path | None = None):
        # `api` injects an huggingface_hub-compatible client (tests); the
        # real client is built lazily at call time with the env token.
        self._api = api
        self._jobs_dir = jobs_dir

    def _client(self):
        if self._api is not None:
            return self._api
        token = resolve_hf_token()
        if not token:
            raise ProviderTokenMissingError(
                f"no Hugging Face token found — save one in Studio Settings "
                f"({TOKEN_SECRET}), or export {TOKEN_ENV}, or run 'hf auth login'"
            )
        from huggingface_hub import HfApi

        return HfApi(token=token)

    # -- contract operations --------------------------------------------------

    def credential_status(self) -> dict:
        return {
            "label": "Hugging Face token",
            "hint": "Remote training on Hugging Face Jobs, billed to your account. Needs Jobs and repo write permissions. HF_TOKEN or 'hf auth login' also work.",
            **hf_token_status(),
        }

    def set_credential(self, value: str | None) -> dict:
        from src.common.secrets import delete_secret, save_secret

        if value is None:
            delete_secret(TOKEN_SECRET)
        else:
            value = value.strip()
            if not value.startswith("hf_") or len(value) < 8 or len(value) > 256:
                raise ValueError("Hugging Face tokens start with 'hf_' and are 8-256 characters")
            save_secret(TOKEN_SECRET, value)
        return self.credential_status()

    def validate_config(self, config: dict) -> dict:
        config = dict(config or {})
        for key in _CREDENTIAL_KEYS:
            if key in config:
                raise ValueError(
                    f"provider setting '{key}' looks like a credential; use the "
                    f"{TOKEN_ENV} environment variable instead"
                )
        # The orchestrator merges a request-level hardware override as "hardware".
        flavor = config.get("hardware") or config.get("flavor") or DEFAULT_FLAVOR
        validated = {"flavor": str(flavor)}
        for key in ("workload_repo", "namespace", "wheel"):
            if config.get(key) is not None:
                validated[key] = str(config[key])
        return validated

    def list_hardware(self) -> list[dict]:
        return [
            {
                "name": hw.name,
                "pretty_name": hw.pretty_name,
                "cpu": hw.cpu,
                "ram": hw.ram,
                "accelerator": getattr(hw.accelerator, "value", hw.accelerator),
                "unit_cost_usd": hw.unit_cost_usd,
                "unit_label": hw.unit_label,
            }
            for hw in self._client().list_jobs_hardware()
        ]

    def prepare(self, job: RemoteJobSnapshot) -> dict:
        config = job.config or {}
        provider_config = config.get("provider_config") or {}
        dataset = config.get("dataset") or {}
        repo_id = self._repo_id(provider_config)
        jobs_dir = self._jobs_dir or REMOTE_JOBS_DIR
        destination = jobs_dir / job.id

        built = build_workload(
            config,
            wheel=self._resolve_wheel(provider_config),
            destination=destination,
            source=dataset.get("source_path"),
            data_type=dataset.get("data_type"),
        )

        api = self._client()
        api.create_repo(repo_id, repo_type="dataset", private=True, exist_ok=True)
        bundle_path = f"jobs/{job.id}/workload.zip"
        api.upload_file(
            path_or_fileobj=str(built["archive"]),
            path_in_repo=bundle_path,
            repo_id=repo_id,
            repo_type="dataset",
        )
        return {
            **built,  # bundle_dir, archive, config, manifest — kept for callers
            "repo_id": repo_id,
            "bundle_path": bundle_path,
            "output_path": f"jobs/{job.id}/output",
            "flavor": provider_config.get("flavor", DEFAULT_FLAVOR),
        }

    def submit(self, job: RemoteJobSnapshot, workload: dict) -> str:
        timeout = (job.config or {}).get("timeout_seconds")
        jobs_dir = self._jobs_dir or REMOTE_JOBS_DIR
        jobs_dir.mkdir(parents=True, exist_ok=True)
        script = jobs_dir / job.id / "bootstrap.py"
        script.parent.mkdir(parents=True, exist_ok=True)
        script.write_text(
            _BOOTSTRAP_TEMPLATE.format(
                repo_id=workload["repo_id"],
                bundle_path=workload["bundle_path"],
                job_id=job.id,
            )
        )

        token = resolve_hf_token()
        if not token and self._api is None:
            raise ProviderTokenMissingError(
                "no Hugging Face token found — the job cannot download its workload "
                f"bundle; save one in Studio Settings or export {TOKEN_ENV}"
            )
        secrets = {"HF_TOKEN": token} if token else None

        job_info = self._client().run_uv_job(
            script=str(script),
            flavor=workload.get("flavor") or DEFAULT_FLAVOR,
            timeout=int(timeout) if timeout is not None else None,
            name=f"tam-{job.id}",
            labels={"tam_job_id": job.id},
            secrets=secrets,
        )
        return job_info.id

    def get_status(self, job: RemoteJobSnapshot):
        info = self._client().inspect_job(job_id=job.external_id)
        stage = _stage_value(info.status.stage)
        message = info.status.message or ""
        if stage == "SCHEDULING":
            return JobStatus.SUBMITTED
        if stage == "RUNNING":
            return JobStatus.RUNNING
        if stage == "COMPLETED":
            return JobStatus.COMPLETED
        if stage in ("CANCELED", "DELETED"):
            return JobStatus.CANCELLED
        if stage == "ERROR":
            if "timeout" in message.lower():
                return JobStatus.TIMED_OUT
            return JobStatus.FAILED
        raise HuggingFaceProviderError(
            f"unrecognized Hugging Face job stage '{stage}' for job {job.external_id}"
        )

    def get_logs(self, job: RemoteJobSnapshot) -> str:
        chunks = self._client().fetch_job_logs(job_id=job.external_id)
        return "".join(chunks)

    def cancel(self, job: RemoteJobSnapshot) -> None:
        self._client().cancel_job(job_id=job.external_id)

    def retrieve_artifacts(self, job: RemoteJobSnapshot, destination: Path) -> Path:
        repo_id = self._repo_id((job.config or {}).get("provider_config") or {})
        output_path = f"jobs/{job.id}/output"
        destination = Path(destination)
        destination.mkdir(parents=True, exist_ok=True)
        self._client().snapshot_download(
            repo_id=repo_id,
            repo_type="dataset",
            allow_patterns=[f"{output_path}/**"],
            local_dir=str(destination),
        )

        output_dir = destination / output_path
        result_path = output_dir / "result.json"
        if not result_path.is_file():
            raise HuggingFaceProviderError(
                f"job {job.id} produced no result.json at {output_path} in {repo_id}; "
                "check the job logs"
            )
        model_id = json.loads(result_path.read_text()).get("model_id")
        model_dir = output_dir / "tam_home" / "models" / str(model_id)
        if not (model_dir / "metadata.json").is_file():
            raise HuggingFaceProviderError(
                f"model artifact missing metadata.json for job {job.id}: {model_dir}"
            )
        return model_dir

    # -- helpers ----------------------------------------------------------------

    def _repo_id(self, provider_config: dict) -> str:
        repo = provider_config.get("workload_repo")
        if repo:
            return repo
        namespace = provider_config.get("namespace") or self._client().whoami()["name"]
        return f"{namespace}/{DEFAULT_REPO_SUFFIX}"

    def _resolve_wheel(self, provider_config: dict) -> Path:
        wheel = provider_config.get("wheel")
        if wheel:
            path = Path(wheel)
            if not path.is_file():
                raise HuggingFaceProviderError(f"TAM wheel not found at configured path: {path}")
            return path
        dist = Path("dist")
        candidates = sorted(dist.glob("trainamodel-*.whl"), key=lambda p: p.stat().st_mtime)
        if not candidates:
            raise HuggingFaceProviderError(
                "no TAM wheel found in dist/ — build one first (uv build) or set the "
                "'wheel' provider setting"
            )
        return candidates[-1]


def register_huggingface_provider() -> None:
    """Register the Hugging Face provider under its name in the registry."""
    from src.remote.registry import register_provider

    register_provider(HuggingFaceProvider())


__all__ = [
    "DEFAULT_FLAVOR",
    "HuggingFaceProvider",
    "HuggingFaceProviderError",
    "PROVIDER_NAME",
    "ProviderTokenMissingError",
    "hf_token_status",
    "register_huggingface_provider",
    "resolve_hf_token",
]
