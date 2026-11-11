"""Repository layer: the only place application services touch the database.

Each repository is bound to one session and offers plain CRUD. Sessions are
per-operation and never shared between threads.
"""

from __future__ import annotations

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from src.db.models import (
    DatasetRecord,
    ModelRecord,
    ProviderConfigRecord,
    RemoteJobRecord,
    TrainingRunRecord,
)
from src.remote.lifecycle import (
    TERMINAL_STATUSES,
    ConcurrentJobUpdateError,
    JobStatus,
    coerce_status,
    validate_transition,
)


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


class RemoteJobNotFoundError(Exception):
    """Raised when a remote job id does not exist."""


def remote_job_to_dict(row: RemoteJobRecord) -> dict:
    """Reconstruct the remote job API shape from a row."""
    return {
        "id": row.id,
        "provider": row.provider,
        "external_id": row.external_id,
        "status": row.status,
        "model_id": row.model_id,
        "config": row.config or {},
        "result": row.result,
        "error": row.error,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


class RemoteJobRepository:
    def __init__(self, session: Session):
        self._session = session

    def add(self, record: RemoteJobRecord) -> RemoteJobRecord:
        self._session.add(record)
        return record

    def get(self, job_id: str) -> RemoteJobRecord | None:
        return self._session.get(RemoteJobRecord, job_id)

    def list(self) -> list[RemoteJobRecord]:
        return list(
            self._session.scalars(select(RemoteJobRecord).order_by(RemoteJobRecord.created_at))
        )

    def list_active(self) -> list[RemoteJobRecord]:
        """Jobs in a non-terminal state (candidates for restart recovery)."""
        terminal = [status.value for status in TERMINAL_STATUSES]
        return list(
            self._session.scalars(
                select(RemoteJobRecord)
                .where(RemoteJobRecord.status.notin_(terminal))
                .order_by(RemoteJobRecord.created_at)
            )
        )

    def transition(
        self,
        job_id: str,
        target: JobStatus | str,
        *,
        expected: JobStatus | str | None = None,
        **fields,
    ) -> RemoteJobRecord:
        """Move a job to a target state, validated and concurrency-safe.

        The update is a compare-and-swap on the current status when
        `expected` is given; if another thread moved the job first, raises
        ConcurrentJobUpdateError. Extra column values (external_id, result,
        error, ...) are written atomically with the transition.
        """
        target_status = coerce_status(target)
        row = self._session.get(RemoteJobRecord, job_id)
        if row is None:
            raise RemoteJobNotFoundError(job_id)
        current = coerce_status(row.status)

        if expected is not None:
            # Compare-and-swap: a stale caller view is a concurrency error;
            # the lifecycle is validated against the expected state only when
            # the caller's view still matches reality.
            expected_status = coerce_status(expected)
            if current is not expected_status:
                raise ConcurrentJobUpdateError(
                    f"job {job_id} is {current.value}, not {expected_status.value}"
                )
            validate_transition(expected_status, target_status)
        else:
            validate_transition(current, target_status)

        statement = (
            update(RemoteJobRecord)
            .where(RemoteJobRecord.id == job_id)
            .values(status=target_status.value, **fields)
        )
        if expected is not None:
            expected_status = coerce_status(expected)
            statement = statement.where(RemoteJobRecord.status == expected_status.value)
        if self._session.execute(statement).rowcount == 0:
            raise ConcurrentJobUpdateError(f"job {job_id} state changed concurrently")
        self._session.flush()
        self._session.refresh(row)
        return row

    def delete(self, job_id: str) -> bool:
        row = self._session.get(RemoteJobRecord, job_id)
        if row is None:
            return False
        self._session.delete(row)
        # flush so a second delete in the same session sees the row gone
        self._session.flush()
        return True


class ProviderConfigCredentialError(ValueError):
    """Raised when persisted provider settings contain credential-like keys."""


# Credential-looking setting names refused by ProviderConfigRepository; secrets
# belong in environment variables, not the database.
_CREDENTIAL_KEYS = frozenset(
    {"token", "secret", "password", "api_key", "apikey", "credential", "credentials"}
)


class ProviderConfigRepository:
    def __init__(self, session: Session):
        self._session = session

    def get(self, provider_id: str) -> ProviderConfigRecord | None:
        return self._session.get(ProviderConfigRecord, provider_id)

    def list(self) -> list[ProviderConfigRecord]:
        return list(
            self._session.scalars(select(ProviderConfigRecord).order_by(ProviderConfigRecord.id))
        )

    def upsert(
        self,
        provider_id: str,
        *,
        name: str | None = None,
        settings: dict | None = None,
        enabled: bool = True,
    ) -> ProviderConfigRecord:
        for key in settings or {}:
            if str(key).lower() in _CREDENTIAL_KEYS:
                raise ProviderConfigCredentialError(
                    f"provider setting '{key}' looks like a credential; pass credentials "
                    "through environment variables instead of persisted provider settings"
                )
        row = self._session.get(ProviderConfigRecord, provider_id)
        if row is None:
            row = ProviderConfigRecord(id=provider_id)
        row.name = name
        row.enabled = enabled
        if settings is not None:
            row.settings = dict(settings)
        self._session.add(row)
        return row

    def delete(self, provider_id: str) -> bool:
        row = self._session.get(ProviderConfigRecord, provider_id)
        if row is None:
            return False
        self._session.delete(row)
        return True
