"""Training routes."""

import json
import shutil
from pathlib import Path

import structlog
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()
log = structlog.get_logger()

TAM_DIR = Path.home() / ".tam" / "models"


class TrainRequest(BaseModel):
    dataset_id: str
    task: str | None = None
    epochs: int = 10
    batch_size: int = 32
    lr: float = 0.001
    optimizer: str = "adam"
    val_split: float = 0.15
    test_split: float = 0.15
    device: str = "auto"


@router.get("")
def list_models() -> dict:
    log.info("training_models_list_started")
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
                    "epochs": meta.get("epochs"),
                    "optimizer": meta.get("optimizer"),
                    "created_at": meta.get("created_at"),
                })
    log.info("training_models_list_completed", count=len(models))
    return {"models": models}


@router.get("/{model_id}")
def get_model(model_id: str) -> dict:
    log.info("training_model_get_started", model_id=model_id)
    model_dir = TAM_DIR / model_id
    meta_path = model_dir / "metadata.json"
    if not meta_path.exists():
        log.warning("training_model_not_found", model_id=model_id)
        raise HTTPException(status_code=404, detail="Model not found")

    meta = json.loads(meta_path.read_text())
    log.info("training_model_get_completed", model_id=model_id)
    return {
        "id": model_id,
        "name": meta.get("dataset_name", model_id),
        "task_type": meta.get("task_type"),
        "model_class": meta.get("model_class"),
        "num_features": meta.get("num_features"),
        "num_classes": meta.get("num_classes"),
        "target_column": meta.get("target_column"),
        "epochs": meta.get("epochs"),
        "batch_size": meta.get("batch_size"),
        "lr": meta.get("lr"),
        "optimizer": meta.get("optimizer"),
        "split": meta.get("split"),
        "test": meta.get("test"),
        "created_at": meta.get("created_at"),
    }


@router.delete("/{model_id}")
def delete_model(model_id: str) -> dict:
    log.info("training_model_delete_started", model_id=model_id)
    model_dir = TAM_DIR / model_id
    if not model_dir.exists():
        log.warning("training_model_not_found", model_id=model_id)
        raise HTTPException(status_code=404, detail="Model not found")
    shutil.rmtree(model_dir)
    log.info("training_model_delete_completed", model_id=model_id)
    return {"deleted": model_id}
