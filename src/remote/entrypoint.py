#!/usr/bin/env python3
"""TAM remote workload entrypoint.

Runs inside an isolated environment where the TAM wheel and the bundle's
requirements.txt are installed. It invokes TAM's existing Dataset and
Trainer unchanged — no training logic is duplicated here — and writes
outputs to <bundle>/output/ using TAM's regular ~/.tam layout:

    output/
      logs.txt         captured stdout/stderr of the training run
      error.txt        traceback when the workload fails (exit code 1)
      result.json      summary when it succeeds (exit code 0)
      tam_home/        TAM_HOME for the run: models/<id>/, datasets/<id>/

Usage:
    python entrypoint.py [BUNDLE_DIR]     (defaults to this script's directory)

Run it in its own interpreter: TAM_HOME is set before importing TAM, and
src.common.config captures the environment at import time.
"""

from __future__ import annotations

import json
import os
import shutil
import sys
import traceback
from contextlib import contextmanager
from pathlib import Path

CONFIG_FILE = "config.json"
DEFAULT_OUTPUT_DIR = "output"
TAM_HOME_SUBDIR = "tam_home"

# Trainer parameters accepted in config["training"] (mirrors TrainingService.start).
_TRAINER_PARAMS = (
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

_HINT = (
    "Hint: the workload runs in an isolated environment. Install the TAM wheel and "
    "the bundle's requirements first (see manifest.json): "
    "pip install <wheel> -r requirements.txt"
)


def _resolve_output_dir(bundle_dir: Path, config: dict) -> Path:
    output = Path(config.get("output_dir") or DEFAULT_OUTPUT_DIR)
    return output if output.is_absolute() else bundle_dir / output


def _restore_payload(bundle_dir: Path, dataset_cfg: dict) -> None:
    """Place the bundled dataset files back at their original source path.

    Dataset ids are md5(source + name); restoring the payload at the recorded
    source path makes the remote run compute the same id as a local run.
    """
    payload = dataset_cfg.get("payload")
    if not payload:
        return  # reference mode: the source is resolved remotely (e.g. URL)
    source = Path(dataset_cfg["source"])
    payload_path = bundle_dir / payload
    target = source if source.is_absolute() else bundle_dir / source
    if payload_path.is_dir():
        if target.exists():
            shutil.rmtree(target)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(payload_path, target)
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(payload_path, target)


def _restore_base_model(bundle_dir: Path, config: dict, tam_home: Path) -> None:
    """Place a bundled base model into the run's models dir (for fine-tuning)."""
    base_model_id = (config.get("training") or {}).get("base_model_id")
    if not base_model_id:
        return
    source = bundle_dir / "models" / base_model_id
    target = tam_home / "models" / base_model_id
    if not source.is_dir():
        return
    if target.exists():
        shutil.rmtree(target)
    shutil.copytree(source, target)


def run_workload(bundle_dir: Path, config: dict | None = None) -> dict:
    """Run the workload's training; returns a summary dict.

    Raises on any failure; the caller (main) handles error reporting.
    """
    bundle_dir = Path(bundle_dir)
    config = config or json.loads((bundle_dir / CONFIG_FILE).read_text())
    output_dir = _resolve_output_dir(bundle_dir, config)
    tam_home = output_dir / TAM_HOME_SUBDIR

    os.environ["TAM_HOME"] = str(tam_home)

    # Imported after TAM_HOME so TAM writes under the bundle's output dir.
    from src.dataset import Dataset
    from src.trainer import Trainer

    dataset_cfg = config["dataset"]
    training = config.get("training") or {}

    # Relative dataset sources resolve inside the bundle.
    os.chdir(bundle_dir)
    _restore_payload(bundle_dir, dataset_cfg)
    _restore_base_model(bundle_dir, config, tam_home)

    dataset = Dataset(
        dataset_cfg["source"],
        name=dataset_cfg.get("name"),
        target_column=dataset_cfg.get("target_column"),
    ).load()
    trainer_kwargs = {k: training[k] for k in _TRAINER_PARAMS if training.get(k) is not None}
    result = Trainer(dataset=dataset, **trainer_kwargs).train()

    model_path = Path(result["model_path"])
    missing = [name for name in ("metadata.json", "model.pt") if not (model_path / name).is_file()]
    if missing:
        raise RuntimeError(f"Trainer did not produce expected model files: {', '.join(missing)}")

    return {
        "status": "completed",
        "dataset_id": dataset.metadata.id,
        "model_id": model_path.name,
        "model_path": str(model_path.relative_to(bundle_dir)),
        "plot_path": (
            str(Path(result["plot_path"]).relative_to(bundle_dir))
            if result.get("plot_path") and Path(result["plot_path"]).exists()
            else None
        ),
        "history": result.get("history"),
        "test": result.get("test"),
        "logs": result.get("logs", ""),
    }


@contextmanager
def _tee_logs(logs_path: Path):
    """Copy everything written to stdout/stderr into logs_path."""
    logs_path.parent.mkdir(parents=True, exist_ok=True)

    class _Tee:
        def __init__(self, original):
            self._original = original

        def write(self, data):
            with open(logs_path, "a") as fh:
                fh.write(data)
            self._original.write(data)

        def flush(self):
            self._original.flush()

    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = _Tee(old_out), _Tee(old_err)
    try:
        yield
    finally:
        sys.stdout, sys.stderr = old_out, old_err


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    bundle_dir = Path(args[0]).resolve() if args else Path(__file__).resolve().parent

    config: dict = {}
    config_error = None
    try:
        config = json.loads((bundle_dir / CONFIG_FILE).read_text())
    except Exception as exc:  # unreadable/missing/malformed config
        config_error = exc

    output_dir = _resolve_output_dir(bundle_dir, config)
    try:
        with _tee_logs(output_dir / "logs.txt"):
            try:
                if config_error is not None:
                    raise RuntimeError(f"Could not read {CONFIG_FILE} in {bundle_dir}: {config_error}")
                summary = run_workload(bundle_dir, config)
            except Exception:
                traceback.print_exc()  # tee'd into logs.txt
                raise
    except Exception:
        error_path = output_dir / "error.txt"
        error_path.parent.mkdir(parents=True, exist_ok=True)
        error_path.write_text(traceback.format_exc() + "\n\n" + _HINT + "\n")
        print(f"TAM workload failed — see {error_path}", file=sys.stderr)
        return 1

    (output_dir / "result.json").write_text(json.dumps(summary, indent=2))
    print(f"TAM workload completed — model {summary['model_id']} in {summary['model_path']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
