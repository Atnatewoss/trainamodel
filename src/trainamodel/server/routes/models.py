"""Model routes."""

import json
import os
import subprocess
import sys
import threading
import time
import uuid
from dataclasses import dataclass
from pathlib import Path

import structlog
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from src.common.config import MODELS_DIR
from src.services.model import ModelService, ModelNotFoundError

router = APIRouter()
log = structlog.get_logger()
svc = ModelService()

HF_TIMEOUT_SECONDS = 600


class HuggingFaceImportRequest(BaseModel):
    model_id: str


@dataclass
class HFDownloadJob:
    id: str
    model_id: str
    status: str = "running"
    percent: int = 0
    downloaded_bytes: int = 0
    total_bytes: int = 0
    model: dict | None = None
    error: str | None = None


_hf_jobs: dict[str, HFDownloadJob] = {}
_hf_jobs_lock = threading.Lock()


def _extract_script_error(stdout: str, stderr: str) -> str:
    """Extract the actionable error the HF script printed."""
    for line in reversed((stdout or "").strip().splitlines()):
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            payload = json.loads(line)
        except json.JSONDecodeError:
            continue
        if payload.get("error"):
            return str(payload["error"])
    return (stderr or "").strip() or (stdout or "").strip()


def _parse_script_result(stdout: str) -> dict | None:
    text = (stdout or "").strip()
    if text.startswith("TAM_RESULT "):
        text = text[len("TAM_RESULT "):].strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        for line in reversed(text.splitlines()):
            line = line.strip()
            if not line.startswith("{"):
                continue
            try:
                return json.loads(line)
            except json.JSONDecodeError:
                continue
    return None


def _model_dir(model_id: str) -> Path:
    return MODELS_DIR / model_id


def _directory_size(path: Path) -> int:
    """Total bytes of downloaded files, ignoring Hugging Face cache metadata."""
    if not path.exists():
        return 0
    total = 0
    for item in path.rglob("*"):
        if item.is_file() and ".cache" not in item.parts:
            total += item.stat().st_size
    return total


def _size_mb(model_dir: Path, meta: dict | None = None) -> float | None:
    model_path = model_dir / "model.pt"
    if model_path.exists():
        return round(model_path.stat().st_size / (1024 * 1024), 2)
    if meta and meta.get("size_bytes"):
        return round(int(meta["size_bytes"]) / (1024 * 1024), 2)
    size = _directory_size(model_dir)
    return round(size / (1024 * 1024), 2) if size else None


def _num_params(meta: dict) -> int | None:
    """Return stored parameter count, or estimate it for legacy tabular models."""
    stored = meta.get("num_params")
    if isinstance(stored, (int, float)) and stored > 0:
        return int(stored)

    features = int(meta.get("num_features") or 0)
    classes = int(meta.get("num_classes") or 0)
    model_class = meta.get("model_class")
    hidden, half = 128, 64

    if model_class == "TabularClassifier" and features and classes:
        return features * hidden + hidden + 2 * hidden + hidden * half + half + 2 * half + half * classes + classes
    if model_class == "TabularRegressor" and features:
        return features * hidden + hidden + 2 * hidden + hidden * half + half + 2 * half + half + 1
    if model_class == "ImageClassifier" and classes:
        # Conv2d(3,32) + Conv2d(32,64) + Conv2d(64,128) + Linear(128, classes)
        return 896 + 18496 + 73856 + 128 * classes + classes
    return None


def _hf_script() -> Path:
    return Path(__file__).parent.parent.parent.parent.parent / "scripts" / "hf_pull.py"


def _job_payload(job: HFDownloadJob) -> dict:
    return {
        "id": job.id,
        "model_id": job.model_id,
        "status": job.status,
        "percent": job.percent,
        "downloaded_bytes": job.downloaded_bytes,
        "total_bytes": job.total_bytes,
        "model": job.model,
        "error": job.error,
    }


def _run_hf_download(job_id: str, model_id: str) -> None:
    job = _hf_jobs.get(job_id)
    if not job:
        return

    model_dir = MODELS_DIR / f"hf_{model_id.replace('/', '_').replace(chr(92), '_')}"
    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")

    try:
        from huggingface_hub import HfApi

        info = HfApi().model_info(model_id, files_metadata=True, token=token)
        job.total_bytes = sum(int(sibling.size or 0) for sibling in info.siblings)
    except Exception:
        job.total_bytes = 0

    try:
        proc = subprocess.Popen(
            [sys.executable, str(_hf_script())],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        assert proc.stdin and proc.stdout and proc.stderr
        proc.stdin.write(json.dumps({"model_id": model_id}))
        proc.stdin.close()

        started = time.time()
        while proc.poll() is None:
            job.downloaded_bytes = _directory_size(model_dir)
            if job.total_bytes:
                job.percent = min(99, int(job.downloaded_bytes / job.total_bytes * 100))
            if time.time() - started > HF_TIMEOUT_SECONDS:
                proc.kill()
                proc.wait()
                job.status = "error"
                job.error = "HuggingFace import timed out"
                return
            time.sleep(0.25)

        stdout = proc.stdout.read()
        stderr = proc.stderr.read()
        job.downloaded_bytes = _directory_size(model_dir)

        if proc.returncode != 0:
            job.status = "error"
            job.error = _extract_script_error(stdout, stderr) or "HuggingFace import failed"
            log.warning("model_hf_import_failed", model_id=model_id, error=job.error)
            return

        result = _parse_script_result(stdout)
        if not result or result.get("error"):
            job.status = "error"
            job.error = (result or {}).get("error") or "HuggingFace import failed"
            return

        job.model = result
        job.status = "done"
        job.percent = 100
        job.downloaded_bytes = max(job.downloaded_bytes, int(result.get("size_bytes") or 0))
        job.total_bytes = max(job.total_bytes, job.downloaded_bytes)
        log.info("model_hf_import_completed", model_id=model_id, size_bytes=job.downloaded_bytes)
    except Exception as exc:
        job.status = "error"
        job.error = str(exc)
        log.exception("model_hf_import_failed", model_id=model_id, error=str(exc))


@router.get("")
def list_models() -> dict:
    log.info("models_list_started")
    models = svc.list()
    for model in models:
        model_dir = _model_dir(model["id"])
        meta_path = model_dir / "metadata.json"
        meta: dict = {}
        if meta_path.exists():
            meta = json.loads(meta_path.read_text())
            model["target_column"] = meta.get("target_column", "")
            model["split"] = meta.get("split", {})
            model["test"] = meta.get("test", {})
            model["num_features"] = meta.get("num_features", 0)
            model["num_classes"] = meta.get("num_classes", 0)
            model["dataset_id"] = meta.get("dataset_id", "")
            model["hf_model_id"] = meta.get("hf_model_id")
            model["tam_compatible"] = meta.get("tam_compatible", not model["hf_model_id"])
            model["init_mode"] = meta.get("init_mode", "scratch")
            model["base_model_id"] = meta.get("base_model_id")
        model["size_mb"] = _size_mb(model_dir, meta)
        model["num_params"] = _num_params(meta)
        model["has_plot"] = (model_dir / "training_curves.png").exists()
        model["has_model"] = (model_dir / "model.pt").exists()
    log.info("models_list_completed", count=len(models))
    return {"models": models}


@router.get("/hf/jobs/{job_id}")
def get_huggingface_job(job_id: str) -> dict:
    with _hf_jobs_lock:
        job = _hf_jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Hugging Face download job not found")
    return _job_payload(job)


@router.get("/{model_id}")
def get_model(model_id: str) -> dict:
    log.info("model_get_started", model_id=model_id)
    try:
        meta = svc.get(model_id)
    except ModelNotFoundError:
        log.warning("model_not_found", model_id=model_id)
        raise HTTPException(status_code=404, detail="Model not found")
    log.info("model_get_completed", model_id=model_id, task_type=meta.get("task_type"))
    model_dir = _model_dir(model_id)
    return {
        "id": model_id,
        "name": meta.get("dataset_name", model_id),
        "dataset_id": meta.get("dataset_id", ""),
        "dataset_name": meta.get("dataset_name", model_id),
        "task_type": meta.get("task_type"),
        "model_class": meta.get("model_class"),
        "num_features": meta.get("num_features"),
        "num_classes": meta.get("num_classes"),
        "num_params": _num_params(meta),
        "tam_compatible": meta.get("tam_compatible", not meta.get("hf_model_id")),
        "hf_model_id": meta.get("hf_model_id"),
        "target_column": meta.get("target_column"),
        "label_map": meta.get("label_map", {}),
        "epochs": meta.get("epochs"),
        "batch_size": meta.get("batch_size"),
        "lr": meta.get("lr"),
        "optimizer": meta.get("optimizer"),
        "optimizer_kwargs": meta.get("optimizer_kwargs", {}),
        "device": meta.get("device", ""),
        "split": meta.get("split"),
        "test": meta.get("test"),
        "history": meta.get("history"),
        "created_at": meta.get("created_at"),
        "model_path": str(model_dir),
        "size_mb": _size_mb(model_dir, meta),
        "has_plot": (model_dir / "training_curves.png").exists(),
    }


@router.get("/{model_id}/plot")
def get_model_plot(model_id: str) -> FileResponse:
    log.info("model_plot_requested", model_id=model_id)
    try:
        plot_path = svc.get_plot_path(model_id)
    except ModelNotFoundError:
        raise HTTPException(status_code=404, detail="Plot not found")
    return FileResponse(str(plot_path), media_type="image/png")


@router.post("/{model_id}/predict")
def predict(model_id: str, inputs: dict) -> dict:
    log.info("prediction_started", model_id=model_id)
    try:
        result = svc.predict(model_id, inputs)
    except ModelNotFoundError:
        log.warning("model_not_found", model_id=model_id)
        raise HTTPException(status_code=404, detail="Model not found")
    except Exception as e:
        log.exception("prediction_failed", model_id=model_id, error=str(e))
        raise HTTPException(status_code=500, detail=str(e))
    log.info("prediction_completed", model_id=model_id, result_keys=list(result.keys()))
    return result


@router.post("/hf", status_code=202)
def import_from_huggingface(req: HuggingFaceImportRequest) -> dict:
    model_id = req.model_id.strip()
    log.info("model_hf_import_started", model_id=model_id)

    if model_id.count("/") != 1:
        raise HTTPException(
            status_code=400,
            detail="Hugging Face model ID must use the form owner/model",
        )

    script = _hf_script()
    if not script.exists():
        raise HTTPException(status_code=500, detail="HuggingFace import script not found")

    job_id = str(uuid.uuid4())
    with _hf_jobs_lock:
        _hf_jobs[job_id] = HFDownloadJob(id=job_id, model_id=model_id)

    threading.Thread(
        target=_run_hf_download,
        args=(job_id, model_id),
        daemon=True,
        name=f"hf-download-{job_id[:8]}",
    ).start()

    return {"job_id": job_id, "status": "running"}


@router.delete("/{model_id}")
def delete_model(model_id: str) -> dict:
    log.info("model_delete_started", model_id=model_id)
    try:
        svc.delete(model_id)
    except ModelNotFoundError:
        log.warning("model_not_found", model_id=model_id)
        raise HTTPException(status_code=404, detail="Model not found")
    log.info("model_delete_completed", model_id=model_id)
    return {"deleted": model_id}
