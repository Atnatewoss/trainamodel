"""Idempotent reconciliation of on-disk metadata.json into the database.

The JSON files remain the artifact contract (they travel with model.pt and the
dataset files, and are read by TAMModel, Trainer fine-tuning, hf_pull.py, and
generated clients). The database is the structured-metadata store: this module
upserts every directory's metadata into the database on demand and drops rows
whose directories no longer exist.

The scan is the same cost as the pre-database directory scan, so every
existing writer (Trainer, routes, hf_pull.py, manual edits) stays visible with
no route or script changes. Running it again never duplicates rows, so the
JSON-to-database migration for existing installs is simply "run the sync".
"""

from __future__ import annotations

import json
import logging
import threading
from collections.abc import Iterable
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.db.models import DatasetRecord, ModelRecord

logger = logging.getLogger(__name__)

# Serializes reconciliation within a process: concurrent list()/get() calls
# (FastAPI threadpool, job threads) otherwise race check-then-insert on the
# same directory and one INSERT violates the primary key.
_sync_lock = threading.Lock()


def sync_datasets(
    session: Session, datasets_dir: Path, *, only: Iterable[str] | None = None
) -> int:
    """Upsert dataset metadata.json files into the datasets table.

    With `only`, reconcile just those dataset IDs; otherwise reconcile the
    whole directory and delete rows whose directories vanished. Returns the
    number of directories synced.
    """
    if not datasets_dir.exists():
        return 0
    with _sync_lock:
        wanted = set(only) if only is not None else None
        seen: set[str] = set()
        for entry in sorted(datasets_dir.iterdir()):
            if not entry.is_dir() or (wanted is not None and entry.name not in wanted):
                continue
            meta = _read_metadata(entry)
            if meta is None:
                continue
            row = session.get(DatasetRecord, entry.name)
            if row is None:
                row = DatasetRecord(id=entry.name)
            _apply_dataset_meta(row, meta, entry)
            session.add(row)
            seen.add(entry.name)

        if wanted is None:
            _drop_stale_rows(session, DatasetRecord, datasets_dir, seen)
        return len(seen)


def sync_models(
    session: Session, models_dir: Path, *, only: Iterable[str] | None = None
) -> int:
    """Upsert model metadata.json files into the models table. See sync_datasets."""
    if not models_dir.exists():
        return 0
    with _sync_lock:
        wanted = set(only) if only is not None else None
        seen: set[str] = set()
        for entry in sorted(models_dir.iterdir()):
            if not entry.is_dir() or (wanted is not None and entry.name not in wanted):
                continue
            meta = _read_metadata(entry)
            if meta is None:
                continue
            row = session.get(ModelRecord, entry.name)
            if row is None:
                row = ModelRecord(id=entry.name)
            _apply_model_meta(row, meta, entry)
            session.add(row)
            seen.add(entry.name)

        if wanted is None:
            _drop_stale_rows(session, ModelRecord, models_dir, seen)
        return len(seen)


def _read_metadata(entry: Path) -> dict | None:
    meta_path = entry / "metadata.json"
    if not meta_path.exists():
        return None
    try:
        return json.loads(meta_path.read_text())
    except (OSError, json.JSONDecodeError) as exc:
        # Corrupt metadata must not break listing; the file itself is untouched.
        logger.warning("skipping unreadable metadata for %s: %s", entry.name, exc)
        return None


def _drop_stale_rows(session: Session, record_type, base_dir: Path, seen: set[str]) -> None:
    for row in session.scalars(select(record_type)):
        if Path(row.path).parent == base_dir and row.id not in seen:
            session.delete(row)


def _apply_dataset_meta(row: DatasetRecord, meta: dict, entry: Path) -> None:
    row.name = meta.get("name")
    row.data_type = meta.get("data_type")
    row.task_type = meta.get("task_type")
    row.num_rows = meta.get("num_rows")
    row.columns = meta.get("columns")
    row.target_column = meta.get("target_column")
    row.label_map = meta.get("label_map")
    row.source_path = meta.get("source_path")
    row.size_bytes = meta.get("size_bytes")
    row.created_at = meta.get("created_at")
    row.path = str(entry)


def _apply_model_meta(row: ModelRecord, meta: dict, entry: Path) -> None:
    row.dataset_id = meta.get("dataset_id")
    row.dataset_name = meta.get("dataset_name")
    row.task_type = meta.get("task_type")
    row.model_class = meta.get("model_class")
    row.num_features = meta.get("num_features")
    row.num_classes = meta.get("num_classes")
    row.num_params = meta.get("num_params")
    row.target_column = meta.get("target_column")
    row.label_map = meta.get("label_map")
    row.init_mode = meta.get("init_mode")
    row.base_model_id = meta.get("base_model_id")
    row.freeze_backbone = meta.get("freeze_backbone")
    row.transfer = meta.get("transfer")
    row.epochs = meta.get("epochs")
    row.batch_size = meta.get("batch_size")
    row.lr = meta.get("lr")
    row.optimizer = meta.get("optimizer")
    row.optimizer_kwargs = meta.get("optimizer_kwargs")
    row.split = meta.get("split")
    row.device = meta.get("device")
    row.history = meta.get("history")
    row.test = meta.get("test")
    row.size_bytes = meta.get("size_bytes")
    row.hf_model_id = meta.get("hf_model_id")
    row.tam_compatible = meta.get("tam_compatible")
    row.created_at = meta.get("created_at")
    row.path = str(entry)
