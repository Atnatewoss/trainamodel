"""Model routes."""

import json
import shutil
import subprocess
import sys
from pathlib import Path

import structlog
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

router = APIRouter()
log = structlog.get_logger()

TAM_DIR = Path.home() / ".tam" / "models"


class HuggingFaceImportRequest(BaseModel):
    model_id: str


@router.get("")
def list_models() -> dict:
    log.info("models_list_started")
    models = []
    if TAM_DIR.exists():
        for d in TAM_DIR.iterdir():
            if not d.is_dir():
                continue
            meta_path = d / "metadata.json"
            if meta_path.exists():
                meta = json.loads(meta_path.read_text())
                models.append({
                    "id": d.name,
                    "name": meta.get("dataset_name", d.name),
                    "task_type": meta.get("task_type"),
                    "model_class": meta.get("model_class"),
                    "optimizer": meta.get("optimizer"),
                    "epochs": meta.get("epochs"),
                    "created_at": meta.get("created_at"),
                })
    log.info("models_list_completed", count=len(models))
    return {"models": models}


@router.get("/{model_id}")
def get_model(model_id: str) -> dict:
    log.info("model_get_started", model_id=model_id)
    model_dir = TAM_DIR / model_id
    meta_path = model_dir / "metadata.json"
    if not meta_path.exists():
        log.warning("model_not_found", model_id=model_id)
        raise HTTPException(status_code=404, detail="Model not found")

    meta = json.loads(meta_path.read_text())
    log.info("model_get_completed", model_id=model_id, task_type=meta.get("task_type"))
    return {
        "id": model_id,
        "name": meta.get("dataset_name", model_id),
        "task_type": meta.get("task_type"),
        "model_class": meta.get("model_class"),
        "num_features": meta.get("num_features"),
        "num_classes": meta.get("num_classes"),
        "target_column": meta.get("target_column"),
        "label_map": meta.get("label_map", {}),
        "epochs": meta.get("epochs"),
        "batch_size": meta.get("batch_size"),
        "lr": meta.get("lr"),
        "optimizer": meta.get("optimizer"),
        "split": meta.get("split"),
        "test": meta.get("test"),
        "history": meta.get("history"),
        "created_at": meta.get("created_at"),
    }


@router.get("/{model_id}/plot")
def get_model_plot(model_id: str) -> FileResponse:
    log.info("model_plot_requested", model_id=model_id)
    model_dir = TAM_DIR / model_id
    plot_path = model_dir / "training_curves.png"
    if not plot_path.exists():
        raise HTTPException(status_code=404, detail="Plot not found")
    return FileResponse(str(plot_path), media_type="image/png")


@router.post("/{model_id}/predict")
def predict(model_id: str, inputs: dict) -> dict:
    log.info("prediction_started", model_id=model_id)
    from src.client.base import TAMModel

    model_dir = TAM_DIR / model_id
    if not model_dir.exists():
        log.warning("model_not_found", model_id=model_id)
        raise HTTPException(status_code=404, detail="Model not found")

    try:
        model = TAMModel.load(model_dir)
        result = model.predict(inputs)
        log.info("prediction_completed", model_id=model_id, result_keys=list(result.keys()))
        return result
    except Exception as e:
        log.exception("prediction_failed", model_id=model_id, error=str(e))
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/hf")
def import_from_huggingface(req: HuggingFaceImportRequest) -> dict:
    log.info("model_hf_import_started", model_id=req.model_id)

    project_root = Path(__file__).parent.parent.parent.parent.parent
    script = project_root / "scripts" / "hf_pull.py"

    if not script.exists():
        raise HTTPException(status_code=500, detail="HuggingFace import script not found")

    try:
        proc = subprocess.run(
            [sys.executable, str(script)],
            input=json.dumps({"model_id": req.model_id}),
            capture_output=True,
            text=True,
            timeout=300,
        )

        if proc.returncode != 0:
            raise HTTPException(status_code=500, detail=proc.stderr or "HuggingFace import failed")

        output = proc.stdout.strip()
        if output.startswith("TAM_RESULT "):
            result = json.loads(output[len("TAM_RESULT "):])
        else:
            result = json.loads(output)

        if "error" in result:
            raise HTTPException(status_code=500, detail=result["error"])

        log.info("model_hf_import_completed", model_id=req.model_id)
        return {"model": result}
    except subprocess.TimeoutExpired:
        raise HTTPException(status_code=500, detail="HuggingFace import timed out")
    except Exception as e:
        log.exception("model_hf_import_failed", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{model_id}")
def delete_model(model_id: str) -> dict:
    log.info("model_delete_started", model_id=model_id)
    model_dir = TAM_DIR / model_id
    if not model_dir.exists():
        log.warning("model_not_found", model_id=model_id)
        raise HTTPException(status_code=404, detail="Model not found")
    shutil.rmtree(model_dir)
    log.info("model_delete_completed", model_id=model_id)
    return {"deleted": model_id}
