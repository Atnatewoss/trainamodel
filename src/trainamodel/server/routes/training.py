"""Training routes."""

import structlog
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from src.services.training import TrainingService, TrainingNotFoundError, DatasetNotFoundError

router = APIRouter()
log = structlog.get_logger()

svc = TrainingService()


class TrainRequest(BaseModel):
    dataset_id: str
    source: str | None = None
    name: str | None = None
    task: str | None = None
    epochs: int = Field(default=10, ge=1, le=10000)
    batch_size: int = Field(default=32, ge=1, le=8192)
    lr: float = Field(default=0.001, gt=0, le=10)
    optimizer: str = "adam"
    optimizer_kwargs: dict | None = None
    val_split: float = Field(default=0.15, ge=0, le=0.9)
    test_split: float = Field(default=0.15, ge=0, le=0.9)
    device: str = "auto"
    target: str | None = None
    init_mode: str = Field(default="scratch", pattern="^(scratch|finetune)$")
    base_model_id: str | None = None
    freeze_backbone: bool = False


@router.get("")
def list_models() -> dict:
    log.info("training_models_list_started")
    models = svc.list()
    log.info("training_models_list_completed", count=len(models))
    return {"models": models}


@router.get("/{model_id}")
def get_model(model_id: str) -> dict:
    log.info("training_model_get_started", model_id=model_id)
    try:
        meta = svc.get(model_id)
    except TrainingNotFoundError:
        log.warning("training_model_not_found", model_id=model_id)
        raise HTTPException(status_code=404, detail="Model not found")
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
        "init_mode": meta.get("init_mode", "scratch"),
        "base_model_id": meta.get("base_model_id"),
        "freeze_backbone": meta.get("freeze_backbone", False),
        "transfer": meta.get("transfer"),
        "created_at": meta.get("created_at"),
    }


@router.post("")
def start_training(req: TrainRequest) -> dict:
    log.info(
        "training_started",
        dataset_id=req.dataset_id,
        task=req.task,
        epochs=req.epochs,
        init_mode=req.init_mode,
        base_model_id=req.base_model_id,
    )

    try:
        result = svc.start(
            dataset_id=req.dataset_id,
            source=req.source,
            name=req.name,
            task=req.task,
            epochs=req.epochs,
            batch_size=req.batch_size,
            lr=req.lr,
            optimizer=req.optimizer,
            optimizer_kwargs=req.optimizer_kwargs,
            val_split=req.val_split,
            test_split=req.test_split,
            device=req.device,
            target=req.target,
            init_mode=req.init_mode,
            base_model_id=req.base_model_id,
            freeze_backbone=req.freeze_backbone,
        )
    except DatasetNotFoundError:
        raise HTTPException(status_code=404, detail="Dataset not found")
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        log.exception("training_failed", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))

    log.info("training_completed", duration=result.get("duration"), test_metrics=result.get("summary", {}).get("test"))
    return {
        "status": result["status"],
        "summary": result["summary"],
        "model_dir": result["model_dir"],
        "logs": result.get("logs", ""),
    }


@router.delete("/{model_id}")
def delete_model(model_id: str) -> dict:
    log.info("training_model_delete_started", model_id=model_id)
    try:
        svc.delete(model_id)
    except TrainingNotFoundError:
        log.warning("training_model_not_found", model_id=model_id)
        raise HTTPException(status_code=404, detail="Model not found")
    log.info("training_model_delete_completed", model_id=model_id)
    return {"deleted": model_id}
