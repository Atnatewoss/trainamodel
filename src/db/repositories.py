"""Repository layer: the only place application services touch the database.

Each repository is bound to one session and offers plain CRUD. Sessions are
per-operation and never shared between threads.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.db.models import DatasetRecord, ModelRecord, TrainingRunRecord


def dataset_metadata(row: DatasetRecord) -> dict:
    """Reconstruct the dataset metadata.json contract from a row."""
    return {
        "id": row.id,
        "name": row.name,
        "data_type": row.data_type,
        "task_type": row.task_type,
        "num_rows": row.num_rows,
        "columns": row.columns or [],
        "target_column": row.target_column,
        "label_map": row.label_map,
        "source_path": row.source_path,
        "created_at": row.created_at,
        "size_bytes": row.size_bytes,
    }


def model_metadata(row: ModelRecord) -> dict:
    """Reconstruct the model metadata.json contract from a row.

    Covers Trainer-written and hf_pull.py-written metadata key sets.
    """
    return {
        "id": row.id,
        "dataset_id": row.dataset_id,
        "dataset_name": row.dataset_name,
        "task_type": row.task_type,
        "model_class": row.model_class,
        "num_features": row.num_features,
        "num_classes": row.num_classes,
        "num_params": row.num_params,
        "target_column": row.target_column,
        "label_map": row.label_map,
        "init_mode": row.init_mode,
        "base_model_id": row.base_model_id,
        "freeze_backbone": row.freeze_backbone,
        "transfer": row.transfer,
        "epochs": row.epochs,
        "batch_size": row.batch_size,
        "lr": row.lr,
        "optimizer": row.optimizer,
        "optimizer_kwargs": row.optimizer_kwargs,
        "split": row.split,
        "device": row.device,
        "history": row.history,
        "test": row.test,
        "size_bytes": row.size_bytes,
        "hf_model_id": row.hf_model_id,
        "tam_compatible": row.tam_compatible,
        "created_at": row.created_at,
    }


class DatasetRepository:
    def __init__(self, session: Session):
        self._session = session

    def list(self) -> list[DatasetRecord]:
        return list(self._session.scalars(select(DatasetRecord).order_by(DatasetRecord.id)))

    def get(self, dataset_id: str) -> DatasetRecord | None:
        return self._session.get(DatasetRecord, dataset_id)

    def upsert(self, record: DatasetRecord) -> DatasetRecord:
        self._session.add(record)
        return record

    def delete(self, dataset_id: str) -> bool:
        row = self._session.get(DatasetRecord, dataset_id)
        if row is None:
            return False
        self._session.delete(row)
        return True


class ModelRepository:
    def __init__(self, session: Session):
        self._session = session

    def list(self) -> list[ModelRecord]:
        return list(self._session.scalars(select(ModelRecord).order_by(ModelRecord.id)))

    def get(self, model_id: str) -> ModelRecord | None:
        return self._session.get(ModelRecord, model_id)

    def upsert(self, record: ModelRecord) -> ModelRecord:
        self._session.add(record)
        return record

    def delete(self, model_id: str) -> bool:
        row = self._session.get(ModelRecord, model_id)
        if row is None:
            return False
        self._session.delete(row)
        return True


class TrainingRunRepository:
    def __init__(self, session: Session):
        self._session = session

    def add(self, record: TrainingRunRecord) -> TrainingRunRecord:
        self._session.add(record)
        return record

    def get(self, run_id: str) -> TrainingRunRecord | None:
        return self._session.get(TrainingRunRecord, run_id)

    def list(self) -> list[TrainingRunRecord]:
        return list(
            self._session.scalars(select(TrainingRunRecord).order_by(TrainingRunRecord.created_at))
        )

    def list_for_model(self, model_id: str) -> list[TrainingRunRecord]:
        return list(
            self._session.scalars(
                select(TrainingRunRecord).where(TrainingRunRecord.model_id == model_id)
            )
        )
