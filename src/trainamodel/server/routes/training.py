"""Training routes."""

import json
import shutil
import time
from pathlib import Path

import structlog
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()
log = structlog.get_logger()

TAM_DIR = Path.home() / ".tam" / "models"
DATASETS_DIR = Path.home() / ".tam" / "datasets"


class TrainRequest(BaseModel):
    dataset_id: str
    source: str | None = None
    name: str | None = None
    task: str | None = None
    epochs: int = 10
    batch_size: int = 32
    lr: float = 0.001
    optimizer: str = "adam"
    optimizer_kwargs: dict | None = None
    val_split: float = 0.15
    test_split: float = 0.15
    device: str = "auto"
    target: str | None = None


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
        "history": meta.get("history"),
        "created_at": meta.get("created_at"),
    }


@router.post("")
def start_training(req: TrainRequest) -> dict:
    log.info("training_started", dataset_id=req.dataset_id, task=req.task, epochs=req.epochs)

    from src.dataset import Dataset
    from src.trainer import Trainer

    # Find dataset source
    source = req.source
    if not source:
        dataset_dir = DATASETS_DIR / req.dataset_id
        meta_path = dataset_dir / "metadata.json"
        if not meta_path.exists():
            raise HTTPException(status_code=404, detail="Dataset not found")
        meta = json.loads(meta_path.read_text())
        source = meta.get("source_path", str(dataset_dir))

    try:
        dataset = Dataset(source, name=req.name, target_column=req.target)
        dataset.load()

        trainer = Trainer(
            dataset=dataset,
            epochs=req.epochs,
            batch_size=req.batch_size,
            lr=req.lr,
            optimizer=req.optimizer,
            optimizer_kwargs=req.optimizer_kwargs,
            val_split=req.val_split,
            test_split=req.test_split,
            device=req.device,
            task=req.task,
        )

        start_time = time.time()
        result = trainer.train()
        duration = time.time() - start_time

        log.info("training_completed", duration=duration, test_metrics=result.get("test"))
        return {
            "status": "done",
            "summary": result,
            "logs": result.get("logs", []),
            "model_dir": str(TAM_DIR / result.get("model_id", "")),
        }
    except Exception as e:
        log.exception("training_failed", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))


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
