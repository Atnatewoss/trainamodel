"""TrainingService — orchestrates the Dataset → Trainer → Model flow.

Responsibilities:
  - Start training given a dataset_id and config
  - List training jobs / models
  - Record each completed run in the training_runs table

This service owns the full lifecycle: load dataset, build trainer,
run training, record the run, return result. Both CLI and FastAPI call this.
"""

import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

from src.common.config import DATASETS_DIR, MODELS_DIR
from src.db.config import get_session_factory
from src.db.models import DatasetRecord, ModelRecord, TrainingRunRecord
from src.db.repositories import TrainingRunRepository
from src.db.sync import sync_datasets, sync_models

# Re-exported for API routes and callers that import these from TrainingService.
from src.services.dataset import DatasetNotFoundError  # noqa: F401
from src.services.model import ModelService


class TrainingNotFoundError(Exception):
    """Raised when a training job / model ID does not exist."""


class TrainingService:
    def __init__(self, models_dir: Path | None = None, datasets_dir: Path | None = None, session_factory=None):
        self._models_dir = models_dir or MODELS_DIR
        self._datasets_dir = datasets_dir or DATASETS_DIR
        self._sessions = session_factory or get_session_factory()
        # One implementation of model listing; this service used to duplicate it.
        self._models = ModelService(base_dir=self._models_dir, session_factory=self._sessions)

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
        run_id = self._record_run(
            dataset_id=dataset.metadata.id,
            model_dir=model_dir,
            duration=duration,
            config={
                "dataset_id": dataset_id,
                "name": name,
                "task": task,
                "epochs": epochs,
                "batch_size": batch_size,
                "lr": lr,
                "optimizer": optimizer,
                "optimizer_kwargs": optimizer_kwargs or {},
                "val_split": val_split,
                "test_split": test_split,
                "device": device,
                "target": target,
                "init_mode": init_mode,
                "base_model_id": base_model_id,
                "freeze_backbone": freeze_backbone,
            },
            result={key: value for key, value in result.items() if key != "logs"},
            logs=result.get("logs", ""),
        )

        return {
            "status": "done",
            "run_id": run_id,
            "summary": result,
            "duration": duration,
            "model_dir": model_dir,
            "logs": result.get("logs", ""),
        }

    def list(self) -> list[dict]:
        """Return all trained models as summary dicts."""
        return self._models.list()

    def get(self, model_id: str) -> dict:
        """Return full metadata for a model.

        Raises TrainingNotFoundError if not found.
        """
        from src.services.model import ModelNotFoundError

        try:
            return self._models.get(model_id)
        except ModelNotFoundError:
            raise TrainingNotFoundError(f"Model not found: {model_id}")

    def delete(self, model_id: str) -> None:
        """Delete a model directory.

        Raises TrainingNotFoundError if not found.
        """
        from src.services.model import ModelNotFoundError

        try:
            self._models.delete(model_id)
        except ModelNotFoundError:
            raise TrainingNotFoundError(f"Model not found: {model_id}")

    def _record_run(
        self,
        *,
        dataset_id: str,
        model_dir: str,
        duration: float,
        config: dict,
        result: dict,
        logs: str,
    ) -> str:
        """Persist the completed run; returns the run id."""
        run_id = uuid.uuid4().hex[:12]
        model_id = Path(model_dir).name
        with self._sessions() as session:
            sync_datasets(session, self._datasets_dir)
            sync_models(session, self._models_dir)
            # Runs reference existing rows only; a missing row keeps the FK null.
            model_row = session.get(ModelRecord, model_id)
            dataset_row = session.get(DatasetRecord, dataset_id)
            TrainingRunRepository(session).add(
                TrainingRunRecord(
                    id=run_id,
                    model_id=model_row.id if model_row is not None else None,
                    dataset_id=dataset_row.id if dataset_row is not None else None,
                    status="done",
                    task=config.get("task"),
                    epochs=config.get("epochs"),
                    batch_size=config.get("batch_size"),
                    lr=config.get("lr"),
                    optimizer=config.get("optimizer"),
                    device=config.get("device"),
                    init_mode=config.get("init_mode"),
                    base_model_id=config.get("base_model_id"),
                    config=config,
                    result=result,
                    logs=logs,
                    duration_seconds=duration,
                    finished_at=datetime.now(timezone.utc),
                )
            )
            session.commit()
        return run_id

    def _resolve_dataset_source(self, dataset_id: str) -> str:
        """Resolve a dataset_id to its source_path from the database."""
        from src.services.dataset import DatasetService

        svc = DatasetService(base_dir=self._datasets_dir, session_factory=self._sessions)
        return svc.get_source_path(dataset_id)
