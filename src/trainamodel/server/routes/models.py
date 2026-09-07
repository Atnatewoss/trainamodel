"""Model routes."""

import json
import shutil
from pathlib import Path

import structlog
from fastapi import APIRouter, HTTPException

router = APIRouter()
log = structlog.get_logger()

TAM_DIR = Path.home() / ".tam" / "models"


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


@router.post("/{model_id}/predict")
def predict(model_id: str, inputs: dict) -> dict:
    log.info("prediction_started", model_id=model_id)
    import torch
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
