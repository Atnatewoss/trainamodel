"""Workload bundle builder for remote training.

A bundle is a self-contained directory (shipped as workload.zip) that lets
TAM's existing Trainer run in any isolated Python environment:

    entrypoint.py       remote entry script — invokes Dataset + Trainer unchanged
    config.json         dataset identity + training parameters
    requirements.txt    dependencies needed for the dataset's task type
    manifest.json       layout description for providers
    <wheel>             the TAM wheel to install
    dataset/payload/    the dataset's data files (when locally available)
    models/<id>/        base model files, only for init_mode="finetune"

Providers receive the prepared bundle and never reconstruct TAM's training
logic. Only the files above are packaged — no credentials, caches or virtual
environments — and extraction validates archive paths against traversal
(extract_workload).
"""

from __future__ import annotations

import json
import re
import shutil
import zipfile
from dataclasses import asdict, is_dataclass
from pathlib import Path, PurePosixPath

from src.common.config import MODELS_DIR
from src.services.dataset import DatasetNotFoundError, DatasetService

BUNDLE_DIR_NAME = "workload"
ARCHIVE_NAME = "workload.zip"
ENTRYPOINT_NAME = "entrypoint.py"
CONFIG_NAME = "config.json"
REQUIREMENTS_NAME = "requirements.txt"
MANIFEST_NAME = "manifest.json"
OUTPUT_DIR_NAME = "output"

# Dependencies required per dataset type, verified against the loaders'
# runtime imports (tabular CSV/JSONL/parquet go through polars -> pandas;
# image loading builds a pandas table and needs PIL). The wheel's own
# [project].dependencies is the full set; this is the lean set a remote
# environment needs for one task (install with:
# pip install <wheel> --no-deps -r requirements.txt).
TASK_REQUIREMENTS: dict[str, list[str]] = {
    "tabular": ["torch>=2.0.0", "numpy>=1.24", "pandas>=2.0", "polars>=1.0", "matplotlib>=3.7"],
    "image": ["torch>=2.0.0", "numpy>=1.24", "pandas>=2.0", "matplotlib>=3.7", "pillow>=10.0"],
}
# Excel sources need pandas' openpyxl engine at load time.
EXCEL_REQUIREMENTS = ["openpyxl>=3.1"]
# Datasets kept as references (URL sources) are re-resolved remotely via pooch.
REFERENCE_REQUIREMENTS = ["pooch>=1.8"]

# Training parameters forwarded to the remote Trainer (mirrors TrainingService.start).
TRAINING_PARAMS = (
    "epochs",
    "batch_size",
    "lr",
    "optimizer",
    "optimizer_kwargs",
    "val_split",
    "test_split",
    "device",
    "task",
    "init_mode",
    "base_model_id",
    "freeze_backbone",
)

ENTRYPOINT_SOURCE = Path(__file__).parent / ENTRYPOINT_NAME


class WorkloadError(Exception):
    """Base class for workload packaging errors."""


class WorkloadBuildError(WorkloadError):
    """Raised when a workload bundle cannot be built."""


class WorkloadPathError(WorkloadError):
    """Raised on unsafe paths in a workload archive (path traversal)."""


def build_workload(
    request,
    *,
    wheel: Path,
    destination: Path,
    datasets_dir: Path | None = None,
    models_dir: Path | None = None,
    session_factory=None,
    source: str | None = None,
    data_type: str | None = None,
) -> dict:
    """Build a workload bundle directory plus its zip archive.

    `request` is a RemoteTrainingRequest (or an equivalent dict); provider,
    hardware and timeout fields are provider-side and ignored here. Returns
    a descriptor: {"bundle_dir", "archive", "config", "manifest"}.

    `source` and `data_type` supply pre-resolved dataset facts (used by
    execution providers, which must not reach into the database); without
    them the dataset is resolved through DatasetService like local training.
    """
    params = _request_params(request)
    wheel = Path(wheel)
    destination = Path(destination)
    if not wheel.is_file():
        raise WorkloadBuildError(f"TAM wheel not found: {wheel}")

    dataset_id = params.get("dataset_id")
    if not dataset_id:
        raise WorkloadBuildError("Request is missing dataset_id")

    if source is None or data_type is None:
        dataset_service = DatasetService(base_dir=datasets_dir, session_factory=session_factory)
        try:
            dataset_meta = dataset_service.get(dataset_id)
            source = source or dataset_service.get_source_path(dataset_id)
        except DatasetNotFoundError as exc:
            raise WorkloadBuildError(str(exc)) from exc
        data_type = data_type or dataset_meta.get("data_type")

    # Legacy metadata omits data_type; tabular is Dataset.load's fallback loader.
    data_type = str(data_type or "tabular")
    requirements = TASK_REQUIREMENTS.get(data_type)
    if requirements is None:
        raise WorkloadBuildError(
            f"No workload requirements for data type '{data_type}' "
            f"(supported: {', '.join(sorted(TASK_REQUIREMENTS))})"
        )

    bundle_dir = destination / BUNDLE_DIR_NAME
    if bundle_dir.exists():
        shutil.rmtree(bundle_dir)
    bundle_dir.mkdir(parents=True)

    payload, payload_mode = _package_dataset(bundle_dir, source)
    base_model_entry = _package_base_model(bundle_dir, params, models_dir or MODELS_DIR)
    if payload_mode == "reference":
        requirements = requirements + REFERENCE_REQUIREMENTS
    if data_type == "tabular" and Path(source).suffix.lower() in (".xlsx", ".xls"):
        requirements = requirements + EXCEL_REQUIREMENTS

    config = {
        "dataset": {
            "id": dataset_id,
            "source": source,
            "name": params.get("name"),
            "target_column": params.get("target"),
            "data_type": data_type,
            "payload": payload,
        },
        "training": {k: params.get(k) for k in TRAINING_PARAMS},
        "output_dir": OUTPUT_DIR_NAME,
    }
    manifest = {
        "entrypoint": ENTRYPOINT_NAME,
        "config": CONFIG_NAME,
        "requirements": REQUIREMENTS_NAME,
        "wheel": wheel.name,
        "dataset": {"mode": payload_mode, "payload": payload},
        "base_model": base_model_entry,
        "output_dir": OUTPUT_DIR_NAME,
        "tam_version": _wheel_version(wheel.name),
    }

    shutil.copy2(ENTRYPOINT_SOURCE, bundle_dir / ENTRYPOINT_NAME)
    shutil.copy2(wheel, bundle_dir / wheel.name)
    (bundle_dir / CONFIG_NAME).write_text(json.dumps(config, indent=2))
    (bundle_dir / REQUIREMENTS_NAME).write_text("\n".join(requirements) + "\n")
    (bundle_dir / MANIFEST_NAME).write_text(json.dumps(manifest, indent=2))

    archive = destination / ARCHIVE_NAME
    if archive.exists():
        archive.unlink()
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(bundle_dir.rglob("*")):
            if path.is_file():
                zf.write(path, path.relative_to(destination).as_posix())

    return {"bundle_dir": bundle_dir, "archive": archive, "config": config, "manifest": manifest}


def extract_workload(archive: Path, destination: Path) -> Path:
    """Extract a workload archive into destination; returns the bundle dir.

    Every member path is validated first: absolute paths, '..' segments and
    Windows drive letters are rejected (path traversal).
    """
    archive = Path(archive)
    destination = Path(destination)
    try:
        with zipfile.ZipFile(archive) as zf:
            for info in zf.infolist():
                _validate_member(info.filename)
            zf.extractall(destination)
    except zipfile.BadZipFile as exc:
        raise WorkloadPathError(f"Not a valid zip archive: {archive}") from exc

    bundle_dir = destination / BUNDLE_DIR_NAME
    if not (bundle_dir / CONFIG_NAME).is_file():
        raise WorkloadPathError(f"Archive does not contain {BUNDLE_DIR_NAME}/{CONFIG_NAME}: {archive}")
    return bundle_dir


def _request_params(request) -> dict:
    if isinstance(request, dict):
        return request
    if is_dataclass(request):
        return asdict(request)
    raise WorkloadBuildError(f"Unsupported request type: {type(request).__name__}")


def _package_dataset(bundle_dir: Path, source: str) -> tuple[str | None, str]:
    """Copy the dataset's local data into the bundle; returns (payload, mode).

    URL sources are kept as references — data is never re-hosted and no
    credentials travel with the bundle.
    """
    if source.startswith(("http://", "https://")):
        return None, "reference"
    source_path = Path(source)
    if not source_path.exists():
        raise WorkloadBuildError(
            f"Dataset source is neither a local path nor a URL: {source} — cannot bundle it"
        )
    payload_path = bundle_dir / "dataset" / "payload" / source_path.name
    if source_path.is_dir():
        shutil.copytree(source_path, payload_path)
    else:
        payload_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source_path, payload_path)
    return payload_path.relative_to(bundle_dir).as_posix(), "bundled"


def _package_base_model(bundle_dir: Path, params: dict, models_dir: Path) -> str | None:
    """Copy the base model into the bundle when fine-tuning; returns its entry."""
    base_model_id = params.get("base_model_id")
    if not base_model_id or (params.get("init_mode") or "scratch") != "finetune":
        return None
    base_dir = Path(models_dir) / base_model_id
    if not (base_dir / "model.pt").is_file():
        raise WorkloadBuildError(f"Base model not found (needs model.pt): {base_dir}")
    shutil.copytree(base_dir, bundle_dir / "models" / base_model_id)
    return f"models/{base_model_id}"


def _wheel_version(wheel_name: str) -> str:
    # trainamodel-0.1.0-py3-none-any.whl → "0.1.0"
    match = re.match(r"^[A-Za-z0-9._]+-([0-9][^-]*)-", wheel_name)
    return match.group(1) if match else "unknown"


def _validate_member(name: str) -> None:
    path = PurePosixPath(name)
    if path.is_absolute() or ".." in path.parts or re.match(r"^[A-Za-z]:", name):
        raise WorkloadPathError(f"Unsafe path in workload archive: {name!r}")
