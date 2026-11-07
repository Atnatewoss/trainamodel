"""TrainingService — orchestrates the Dataset → Trainer → Model flow.

Responsibilities:
  - Start training given a dataset_id and config
  - List training jobs / models
  - Finish training (called by Trainer.on_complete callback if needed)

This service owns the full lifecycle: load dataset, build trainer,
run training, return result. Both CLI and FastAPI call this.
"""

import json
import shutil
import time
from pathlib import Path

from src.common.config import DATASETS_DIR, MODELS_DIR


class TrainingNotFoundError(Exception):
    """Raised when a training job / model ID does not exist."""


class DatasetNotFoundError(Exception):
    """Raised when the dataset for training is not found."""


class TrainingService:
    def __init__(self, models_dir: Path | None = None, datasets_dir: Path | None = None):
        self._models_dir = models_dir or MODELS_DIR
        self._datasets_dir = datasets_dir or DATASETS_DIR

    def start(
        self,
        *,
        dataset_id: str,
        source: str | None = None,
        name: str | None = None,
        task: str | None = None,
        epochs: int = 10,
        batch_size: int = 32,
        lr: float = 0.001,
        optimizer: str = "adam",
        optimizer_kwargs: dict | None = None,
        val_split: float = 0.15,
        test_split: float = 0.15,
        device: str = "auto",
        target: str | None = None,
        init_mode: str = "scratch",
        base_model_id: str | None = None,
        freeze_backbone: bool = False,
    ) -> dict:
        """Run a training job synchronously and return the result dict.

        If `source` is not provided, the dataset is looked up from
        ~/.tam/datasets/{dataset_id}/metadata.json.

        Returns a dict with keys: status, summary, model_dir.
        Raises DatasetNotFoundError or any Trainer exception.
        """
        from src.dataset import Dataset
        from src.trainer import Trainer

        resolved_source = source or self._resolve_dataset_source(dataset_id)

        dataset = Dataset(resolved_source, name=name, target_column=target)
        dataset.load()

        trainer = Trainer(
            dataset=dataset,
            epochs=epochs,
            batch_size=batch_size,
            lr=lr,
            optimizer=optimizer,
            optimizer_kwargs=optimizer_kwargs or {},
            val_split=val_split,
            test_split=test_split,
            device=device,
            task=task,
            init_mode=init_mode,
            base_model_id=base_model_id,
            freeze_backbone=freeze_backbone,
        )

        start_time = time.time()
        result = trainer.train()
        duration = time.time() - start_time

        model_dir = result.get("model_path", str(self._models_dir / dataset.metadata.id))

        return {
            "status": "done",
            "summary": result,
            "duration": duration,
            "model_dir": model_dir,
            "logs": result.get("logs", ""),
        }

    def list(self) -> list[dict]:
        """Return all trained models as summary dicts."""
        models = []
        if not self._models_dir.exists():
            return models
        for d in sorted(self._models_dir.iterdir()):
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
                    "init_mode": meta.get("init_mode", "scratch"),
                    "base_model_id": meta.get("base_model_id"),
                })
        return models

    def get(self, model_id: str) -> dict:
        """Return full metadata for a model.

        Raises TrainingNotFoundError if not found.
        """
        meta_path = self._models_dir / model_id / "metadata.json"
        if not meta_path.exists():
            raise TrainingNotFoundError(f"Model not found: {model_id}")
        return json.loads(meta_path.read_text())

    def delete(self, model_id: str) -> None:
        """Delete a model directory.

        Raises TrainingNotFoundError if not found.
        """
        model_dir = self._models_dir / model_id
        if not model_dir.exists():
            raise TrainingNotFoundError(f"Model not found: {model_id}")
        shutil.rmtree(model_dir)

    def _resolve_dataset_source(self, dataset_id: str) -> str:
        """Resolve a dataset_id to its source_path from metadata."""
        meta_path = self._datasets_dir / dataset_id / "metadata.json"
        if not meta_path.exists():
            raise DatasetNotFoundError(f"Dataset not found: {dataset_id}")
        meta = json.loads(meta_path.read_text())
        return meta.get("source_path", str(self._datasets_dir / dataset_id))
