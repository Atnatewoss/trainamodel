"""SQLAlchemy declarative records for structured metadata.

Column names mirror the existing metadata.json contracts so rows round-trip
losslessly (see src/db/sync.py). Files stay on the filesystem; rows hold
references via the `path` columns.

Notes on foreign keys:
  - models.dataset_id is a plain reference, not a FK: models outlive their
    datasets (deleting a dataset keeps its models, matching current behavior).
  - training_runs.model_id and training_runs.dataset_id are real FKs; runs are
    only written when the referenced rows exist.
  - remote_jobs and provider_configs are reserved for the remote-execution
    phase and have no writers yet.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class DatasetRecord(Base):
    __tablename__ = "datasets"

    id: Mapped[str] = mapped_column(String(255), primary_key=True)
    name: Mapped[str | None] = mapped_column(String(255))
    data_type: Mapped[str | None] = mapped_column(String(64))
    task_type: Mapped[str | None] = mapped_column(String(64))
    num_rows: Mapped[int | None] = mapped_column(Integer)
    columns: Mapped[list[Any] | None] = mapped_column(JSON)
    target_column: Mapped[str | None] = mapped_column(String(255))
    label_map: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    source_path: Mapped[str | None] = mapped_column(Text)
    path: Mapped[str] = mapped_column(Text)
    size_bytes: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[str | None] = mapped_column(String(64))
    synced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ModelRecord(Base):
    __tablename__ = "models"

    id: Mapped[str] = mapped_column(String(255), primary_key=True)
    dataset_id: Mapped[str | None] = mapped_column(String(255))
    dataset_name: Mapped[str | None] = mapped_column(String(255))
    task_type: Mapped[str | None] = mapped_column(String(64))
    model_class: Mapped[str | None] = mapped_column(String(128))
    num_features: Mapped[int | None] = mapped_column(Integer)
    num_classes: Mapped[int | None] = mapped_column(Integer)
    num_params: Mapped[int | None] = mapped_column(Integer)
    target_column: Mapped[str | None] = mapped_column(String(255))
    label_map: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    init_mode: Mapped[str | None] = mapped_column(String(32))
    base_model_id: Mapped[str | None] = mapped_column(String(255))
    freeze_backbone: Mapped[bool | None] = mapped_column(Boolean)
    transfer: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    epochs: Mapped[int | None] = mapped_column(Integer)
    batch_size: Mapped[int | None] = mapped_column(Integer)
    lr: Mapped[float | None] = mapped_column(Float)
    optimizer: Mapped[str | None] = mapped_column(String(64))
    optimizer_kwargs: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    split: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    device: Mapped[str | None] = mapped_column(String(64))
    history: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    test: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    size_bytes: Mapped[int | None] = mapped_column(Integer)
    hf_model_id: Mapped[str | None] = mapped_column(String(255))
    tam_compatible: Mapped[bool | None] = mapped_column(Boolean)
    path: Mapped[str] = mapped_column(Text)
    created_at: Mapped[str | None] = mapped_column(String(64))
    synced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    runs: Mapped[list["TrainingRunRecord"]] = relationship(
        back_populates="model", passive_deletes=True
    )


class TrainingRunRecord(Base):
    __tablename__ = "training_runs"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: uuid.uuid4().hex)
    model_id: Mapped[str | None] = mapped_column(ForeignKey("models.id", ondelete="CASCADE"))
    dataset_id: Mapped[str | None] = mapped_column(ForeignKey("datasets.id", ondelete="SET NULL"))
    status: Mapped[str] = mapped_column(String(32), default="running")
    task: Mapped[str | None] = mapped_column(String(64))
    epochs: Mapped[int | None] = mapped_column(Integer)
    batch_size: Mapped[int | None] = mapped_column(Integer)
    lr: Mapped[float | None] = mapped_column(Float)
    optimizer: Mapped[str | None] = mapped_column(String(64))
    device: Mapped[str | None] = mapped_column(String(64))
    init_mode: Mapped[str | None] = mapped_column(String(32))
    base_model_id: Mapped[str | None] = mapped_column(String(255))
    config: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    result: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    logs: Mapped[str | None] = mapped_column(Text)
    error: Mapped[str | None] = mapped_column(Text)
    duration_seconds: Mapped[float | None] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    model: Mapped[ModelRecord | None] = relationship(back_populates="runs", passive_deletes=True)
    dataset: Mapped[DatasetRecord | None] = relationship(passive_deletes=True)


class RemoteJobRecord(Base):
    """Provider-independent remote execution job (written by src/remote)."""

    __tablename__ = "remote_jobs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    provider: Mapped[str] = mapped_column(String(64))
    external_id: Mapped[str | None] = mapped_column(String(255))
    model_id: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(32), default="queued")
    config: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    result: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    error: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ProviderConfigRecord(Base):
    """Persisted provider settings; credentials stay in environment variables."""

    __tablename__ = "provider_configs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str | None] = mapped_column(String(255))
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    settings: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class SettingRecord(Base):
    """Reserved for application settings in a later phase."""

    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(255), primary_key=True)
    value: Mapped[Any | None] = mapped_column(JSON)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
