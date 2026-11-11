"""Workload bundle tests: build, extract, path safety, remote entrypoint."""

import hashlib
import json
import os
import subprocess
import sys
import zipfile
from pathlib import Path

import pytest

from src.remote.workload import (
    ARCHIVE_NAME,
    BUNDLE_DIR_NAME,
    TASK_REQUIREMENTS,
    WorkloadBuildError,
    WorkloadPathError,
    build_workload,
    extract_workload,
)

REPO_ROOT = Path(__file__).resolve().parents[2]


def _write_csv(path: Path) -> Path:
    lines = ["size_cm,weight_g,color_score,label"]
    for i in range(30):
        label = "apple" if i % 2 == 0 else "banana"
        lines.append(f"{6 + i * 0.1:.2f},{170 + i},{0.7 + (i % 3) * 0.02:.2f},{label}")
    path.write_text("\n".join(lines) + "\n")
    return path


def _dataset_id(source: str, name: str) -> str:
    # Dataset id contract: md5(source + name)[:12]
    return hashlib.md5(f"{source}{name}".encode()).hexdigest()[:12]


def _make_dataset(base: Path, *, data_type: str = "tabular", name: str = "Fruits"):
    """Create a dataset dir, metadata.json and the real data file it points at."""
    data = _write_csv(base / "data.csv")
    dataset_id = _dataset_id(str(data), name)
    directory = base / "datasets" / dataset_id
    directory.mkdir(parents=True, exist_ok=True)
    meta = {
        "id": dataset_id,
        "name": name,
        "data_type": data_type,
        "source_path": str(data),
        "task_type": "classification",
        "num_rows": 30,
        "columns": [{"name": "size_cm"}, {"name": "weight_g"}, {"name": "color_score"}, {"name": "label"}],
        "created_at": "2026-01-01T00:00:00",
        "size_bytes": data.stat().st_size,
    }
    (directory / "metadata.json").write_text(json.dumps(meta))
    return base / "datasets", str(data), meta


def _make_wheel(base: Path) -> Path:
    wheel = base / "trainamodel-0.1.0-py3-none-any.whl"
    wheel.write_bytes(b"placeholder wheel")
    return wheel


def _request(dataset_id: str, **overrides) -> dict:
    request = {
        "dataset_id": dataset_id,
        "provider": "mock",
        # Defaults to the dataset's registered name so the remote run computes
        # the same dataset id as the registered dataset (name overrides change
        # the id, mirroring local TrainingService.start behaviour).
        "name": "Fruits",
        "epochs": 1,
        "batch_size": 8,
        "device": "cpu",
        "task": "classification",
        "init_mode": "scratch",
    }
    request.update(overrides)
    return request


def _build(tmp_path, session_factory, **request_overrides):
    datasets_dir, source, meta = _make_dataset(tmp_path)
    result = build_workload(
        _request(meta["id"], **request_overrides),
        wheel=_make_wheel(tmp_path),
        destination=tmp_path / "out",
        datasets_dir=datasets_dir,
        session_factory=session_factory,
    )
    return result, meta


def _run_entrypoint(bundle_dir: Path, *, cwd: Path, extra_pythonpath: list[Path] | None = None):
    env = dict(os.environ)
    paths = [str(p) for p in (extra_pythonpath or [])] + [str(REPO_ROOT)]
    env["PYTHONPATH"] = os.pathsep.join(paths)
    return subprocess.run(
        [sys.executable, str(bundle_dir / "entrypoint.py"), str(bundle_dir)],
        cwd=cwd,
        env=env,
        capture_output=True,
        text=True,
        timeout=300,
    )


class TestBuildWorkload:
    def test_creates_bundle_files(self, tmp_path, session_factory):
        result, meta = _build(tmp_path, session_factory)
        bundle = result["bundle_dir"]
        wheel_name = "trainamodel-0.1.0-py3-none-any.whl"
        for name in ("entrypoint.py", "config.json", "requirements.txt", "manifest.json", wheel_name):
            assert (bundle / name).is_file(), name
        assert result["archive"] == tmp_path / "out" / ARCHIVE_NAME
        assert result["archive"].is_file()

        config = result["config"]
        assert config["dataset"]["source"] == meta["source_path"]
        assert config["dataset"]["name"] == "Fruits"
        assert config["dataset"]["id"] == meta["id"]
        assert config["dataset"]["payload"] == "dataset/payload/data.csv"
        assert config["training"]["epochs"] == 1
        assert config["training"]["device"] == "cpu"
        assert config["output_dir"] == "output"
        assert (bundle / "dataset/payload/data.csv").read_text() == Path(meta["source_path"]).read_text()

        manifest = result["manifest"]
        assert manifest["entrypoint"] == "entrypoint.py"
        assert manifest["dataset"]["mode"] == "bundled"
        assert manifest["tam_version"] == "0.1.0"

    def test_tabular_requirements(self, tmp_path, session_factory):
        result, _ = _build(tmp_path, session_factory)
        requirements = (result["bundle_dir"] / "requirements.txt").read_text().splitlines()
        assert "torch>=2.0.0" in requirements
        assert "pandas>=2.0" in requirements
        assert "polars>=1.0" in requirements  # CSV loading goes through polars

    def test_excel_source_adds_openpyxl(self, tmp_path, session_factory):
        datasets_dir, _, meta = _make_dataset(tmp_path)
        excel = tmp_path / "data.xlsx"
        excel.write_bytes(b"placeholder xlsx")
        meta["source_path"] = str(excel)
        (datasets_dir / meta["id"] / "metadata.json").write_text(json.dumps(meta))
        result = build_workload(
            _request(meta["id"]),
            wheel=_make_wheel(tmp_path),
            destination=tmp_path / "out",
            datasets_dir=datasets_dir,
            session_factory=session_factory,
        )
        requirements = (result["bundle_dir"] / "requirements.txt").read_text().splitlines()
        assert "openpyxl>=3.1" in requirements

    def test_image_requirements(self, tmp_path, session_factory):
        datasets_dir, source, meta = _make_dataset(tmp_path, data_type="image")
        result = build_workload(
            _request(meta["id"]),
            wheel=_make_wheel(tmp_path),
            destination=tmp_path / "out",
            datasets_dir=datasets_dir,
            session_factory=session_factory,
        )
        requirements = (result["bundle_dir"] / "requirements.txt").read_text().splitlines()
        assert "pillow>=10.0" in requirements
        assert "polars>=1.0" not in requirements  # image loading has no polars path
        assert "pandas>=2.0" in requirements  # image loader builds a pandas table

    def test_url_source_is_reference_mode(self, tmp_path, session_factory):
        datasets_dir, _, meta = _make_dataset(tmp_path)
        meta["source_path"] = "https://example.com/data.csv"
        (datasets_dir / meta["id"] / "metadata.json").write_text(json.dumps(meta))
        result = build_workload(
            _request(meta["id"]),
            wheel=_make_wheel(tmp_path),
            destination=tmp_path / "out",
            datasets_dir=datasets_dir,
            session_factory=session_factory,
        )
        assert result["config"]["dataset"]["payload"] is None
        assert result["manifest"]["dataset"]["mode"] == "reference"
        requirements = (result["bundle_dir"] / "requirements.txt").read_text().splitlines()
        assert "pooch>=1.8" in requirements

    def test_missing_local_source_raises(self, tmp_path, session_factory):
        datasets_dir, _, meta = _make_dataset(tmp_path)
        meta["source_path"] = str(tmp_path / "nonexistent.csv")
        (datasets_dir / meta["id"] / "metadata.json").write_text(json.dumps(meta))
        with pytest.raises(WorkloadBuildError, match="cannot bundle"):
            build_workload(
                _request(meta["id"]),
                wheel=_make_wheel(tmp_path),
                destination=tmp_path / "out",
                datasets_dir=datasets_dir,
                session_factory=session_factory,
            )

    def test_unknown_dataset_raises(self, tmp_path, session_factory):
        with pytest.raises(WorkloadBuildError, match="not found"):
            build_workload(
                _request("missing"),
                wheel=_make_wheel(tmp_path),
                destination=tmp_path / "out",
                datasets_dir=tmp_path / "datasets",
                session_factory=session_factory,
            )

    def test_missing_wheel_raises(self, tmp_path, session_factory):
        datasets_dir, _, meta = _make_dataset(tmp_path)
        with pytest.raises(WorkloadBuildError, match="wheel not found"):
            build_workload(
                _request(meta["id"]),
                wheel=tmp_path / "no-such.whl",
                destination=tmp_path / "out",
                datasets_dir=datasets_dir,
                session_factory=session_factory,
            )

    def test_unsupported_data_type_raises(self, tmp_path, session_factory):
        datasets_dir, _, meta = _make_dataset(tmp_path, data_type="audio")
        with pytest.raises(WorkloadBuildError, match="audio"):
            build_workload(
                _request(meta["id"]),
                wheel=_make_wheel(tmp_path),
                destination=tmp_path / "out",
                datasets_dir=datasets_dir,
                session_factory=session_factory,
            )

    def test_finetune_bundles_base_model(self, tmp_path, session_factory):
        datasets_dir, _, meta = _make_dataset(tmp_path)
        models_dir = tmp_path / "models"
        base_id = "basemodel01"
        (models_dir / base_id).mkdir(parents=True)
        (models_dir / base_id / "model.pt").write_bytes(b"weights")
        (models_dir / base_id / "metadata.json").write_text("{}")
        result = build_workload(
            _request(meta["id"], init_mode="finetune", base_model_id=base_id),
            wheel=_make_wheel(tmp_path),
            destination=tmp_path / "out",
            datasets_dir=datasets_dir,
            models_dir=models_dir,
            session_factory=session_factory,
        )
        bundle = result["bundle_dir"]
        assert (bundle / "models" / base_id / "model.pt").read_bytes() == b"weights"
        assert result["manifest"]["base_model"] == f"models/{base_id}"
        assert result["config"]["training"]["init_mode"] == "finetune"

    def test_scratch_does_not_bundle_models_dir(self, tmp_path, session_factory):
        result, _ = _build(tmp_path, session_factory)
        assert not (result["bundle_dir"] / "models").exists()
        assert result["manifest"]["base_model"] is None

    def test_bundle_contains_only_expected_paths(self, tmp_path, session_factory):
        result, _ = _build(tmp_path, session_factory)
        bundle = result["bundle_dir"]
        expected_top = {
            "entrypoint.py",
            "config.json",
            "requirements.txt",
            "manifest.json",
            "trainamodel-0.1.0-py3-none-any.whl",
            "dataset",
        }
        assert {p.relative_to(bundle).as_posix() for p in bundle.iterdir()} == expected_top
        dataset_files = [p for p in (bundle / "dataset").rglob("*") if p.is_file()]
        assert dataset_files, "payload should be packaged"
        assert all(p.relative_to(bundle).as_posix().startswith("dataset/payload/") for p in dataset_files)

    def test_accepts_dataclass_request(self, tmp_path, session_factory):
        from src.remote.orchestrator import RemoteTrainingRequest

        datasets_dir, _, meta = _make_dataset(tmp_path)
        request = RemoteTrainingRequest(dataset_id=meta["id"], provider="mock", epochs=1)
        result = build_workload(
            request,
            wheel=_make_wheel(tmp_path),
            destination=tmp_path / "out",
            datasets_dir=datasets_dir,
            session_factory=session_factory,
        )
        assert result["config"]["training"]["epochs"] == 1
        assert result["config"]["training"]["base_model_id"] is None


class TestExtractWorkload:
    def test_roundtrip(self, tmp_path, session_factory):
        result, meta = _build(tmp_path, session_factory)
        bundle = extract_workload(result["archive"], tmp_path / "extracted")
        assert bundle == tmp_path / "extracted" / BUNDLE_DIR_NAME
        assert (bundle / "config.json").is_file()
        assert (bundle / "entrypoint.py").read_text() == (result["bundle_dir"] / "entrypoint.py").read_text()
        assert (bundle / "dataset/payload/data.csv").read_text() == Path(meta["source_path"]).read_text()

    @pytest.mark.parametrize(
        "evil",
        ["../evil.txt", "/etc/passwd", "C:\\Windows\\evil.txt", "workload/../../evil.txt", ".."],
    )
    def test_rejects_unsafe_paths(self, tmp_path, evil):
        archive = tmp_path / "evil.zip"
        with zipfile.ZipFile(archive, "w") as zf:
            zf.writestr(evil, "payload")
        with pytest.raises(WorkloadPathError):
            extract_workload(archive, tmp_path / "dest")
        assert not (tmp_path / "evil.txt").exists()

    def test_rejects_non_zip(self, tmp_path):
        not_a_zip = tmp_path / "evil.zip"
        not_a_zip.write_text("definitely not a zip")
        with pytest.raises(WorkloadPathError, match="valid zip"):
            extract_workload(not_a_zip, tmp_path / "dest")

    def test_rejects_zip_without_workload_config(self, tmp_path):
        archive = tmp_path / "empty.zip"
        with zipfile.ZipFile(archive, "w") as zf:
            zf.writestr("readme.txt", "nothing to see")
        with pytest.raises(WorkloadPathError, match="config.json"):
            extract_workload(archive, tmp_path / "dest")


class TestEntrypoint:
    def test_minimal_training_run(self, tmp_path, session_factory):
        result, meta = _build(tmp_path, session_factory)
        bundle = extract_workload(result["archive"], tmp_path / "extracted")
        proc = _run_entrypoint(bundle, cwd=tmp_path)
        assert proc.returncode == 0, proc.stderr

        output = bundle / "output"
        summary = json.loads((output / "result.json").read_text())
        assert summary["status"] == "completed"
        assert summary["dataset_id"] == meta["id"]
        assert summary["model_id"] == meta["id"]

        model_dir = bundle / summary["model_path"]
        assert (model_dir / "model.pt").is_file()
        model_meta = json.loads((model_dir / "metadata.json").read_text())
        assert model_meta["dataset_id"] == meta["id"]
        assert model_meta["dataset_name"] == "Fruits"
        assert model_meta["task_type"] == "classification"
        assert (output / "logs.txt").read_text().strip()

        # Dataset metadata contract is preserved on the remote side too.
        dataset_meta = json.loads((output / "tam_home/datasets" / meta["id"] / "metadata.json").read_text())
        assert dataset_meta["id"] == meta["id"]
        assert dataset_meta["source_path"] == meta["source_path"]

    def test_name_none_derives_stem_id_like_local(self, tmp_path, session_factory):
        # TrainingService.start() with name=None derives the name from the
        # source stem; the remote run must compute the same id.
        result, meta = _build(tmp_path, session_factory, name=None)
        bundle = extract_workload(result["archive"], tmp_path / "extracted")
        proc = _run_entrypoint(bundle, cwd=tmp_path)
        assert proc.returncode == 0, proc.stderr

        summary = json.loads((bundle / "output" / "result.json").read_text())
        stem_id = _dataset_id(meta["source_path"], Path(meta["source_path"]).stem)
        assert summary["model_id"] == stem_id
        assert summary["model_id"] != meta["id"]

    def test_malformed_config_fails_with_report(self, tmp_path, session_factory):
        result, meta = _build(tmp_path, session_factory)
        bundle = extract_workload(result["archive"], tmp_path / "extracted")
        config = json.loads((bundle / "config.json").read_text())
        config["training"]["epochs"] = 0
        (bundle / "config.json").write_text(json.dumps(config))

        proc = _run_entrypoint(bundle, cwd=tmp_path)
        assert proc.returncode == 1
        output = bundle / "output"
        error = (output / "error.txt").read_text()
        assert "epochs" in error
        assert "Traceback" in error
        assert "epochs" in (output / "logs.txt").read_text()
        assert not (output / "result.json").exists()

    def test_missing_dependency_reports_hint(self, tmp_path, session_factory):
        result, meta = _build(tmp_path, session_factory)
        bundle = extract_workload(result["archive"], tmp_path / "extracted")
        broken = tmp_path / "broken"
        (broken / "src").mkdir(parents=True)
        (broken / "src" / "__init__.py").write_text('raise ImportError("simulated missing dependency")\n')

        proc = _run_entrypoint(bundle, cwd=tmp_path, extra_pythonpath=[broken])
        assert proc.returncode == 1
        error = (bundle / "output" / "error.txt").read_text()
        assert "simulated missing dependency" in error
        assert "requirements.txt" in error  # hint about installing bundle deps

    def test_unreadable_config_fails(self, tmp_path, session_factory):
        result, meta = _build(tmp_path, session_factory)
        bundle = extract_workload(result["archive"], tmp_path / "extracted")
        (bundle / "config.json").write_text("not json at all")

        proc = _run_entrypoint(bundle, cwd=tmp_path)
        assert proc.returncode == 1
        assert (bundle / "output" / "error.txt").exists()
