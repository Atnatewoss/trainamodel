"""DatasetService — manages datasets in ~/.tam/datasets/.

Responsibilities:
  - List, get, and delete datasets
  - Resolve dataset source paths for training

Persistence:
  - Structured metadata lives in the database (default SQLite under TAM_HOME,
    configurable with TAM_DATABASE_URL).
  - Dataset files and their metadata.json artifact stay on the filesystem;
    the idempotent JSON sync in src/db/sync.py reconciles them into the
    database on demand, so every existing writer (routes, hf_pull.py,
    manual edits) keeps working unchanged.

Filesystem layout:
  ~/.tam/datasets/{id}/
    metadata.json
    *.csv / *.json / ...
"""

import shutil
from pathlib import Path

from src.common.config import DATASETS_DIR
from src.db.config import get_session_factory
from src.db.repositories import DatasetRepository, dataset_metadata
from src.db.sync import sync_datasets


class DatasetNotFoundError(Exception):
    """Raised when a dataset ID does not exist."""


class DatasetService:
    def __init__(self, base_dir: Path | None = None, session_factory=None):
        self._dir = base_dir or DATASETS_DIR
        self._sessions = session_factory or get_session_factory()

    def list(self) -> list[dict]:
        """Return all datasets as summary dicts."""
        with self._sessions() as session:
            sync_datasets(session, self._dir)
            rows = DatasetRepository(session).list()
            session.commit()
            return [
                {
                    "id": row.id,
                    "name": row.name or row.id,
                    "source_path": row.source_path or "",
                    "num_rows": row.num_rows,
                    "task_type": row.task_type,
                    "size_bytes": row.size_bytes or 0,
                    "columns": [
                        column.get("name", "") if isinstance(column, dict) else str(column)
                        for column in (row.columns or [])
                    ],
                    "created_at": row.created_at or "",
                }
                for row in rows
            ]

    def get(self, dataset_id: str) -> dict:
        """Return full metadata for a dataset.

        Raises DatasetNotFoundError if not found.
        """
        row = self._get_row(dataset_id)
        if row is None:
            raise DatasetNotFoundError(f"Dataset not found: {dataset_id}")
        return dataset_metadata(row)

    def get_source_path(self, dataset_id: str) -> str:
        """Return the source_path for a dataset, used to feed into Trainer.

        Raises DatasetNotFoundError if not found.
        """
        meta = self.get(dataset_id)
        return meta.get("source_path") or str(self._dir / dataset_id)

    def delete(self, dataset_id: str) -> None:
        """Delete a dataset directory and its database row.

        Raises DatasetNotFoundError if not found.
        """
        dataset_dir = self._dir / dataset_id
        if not dataset_dir.exists():
            raise DatasetNotFoundError(f"Dataset not found: {dataset_id}")
        shutil.rmtree(dataset_dir)
        with self._sessions() as session:
            DatasetRepository(session).delete(dataset_id)
            session.commit()

    def _get_row(self, dataset_id: str):
        """Return the dataset row, reconciling its JSON artifact first."""
        with self._sessions() as session:
            sync_datasets(session, self._dir, only=[dataset_id])
            row = DatasetRepository(session).get(dataset_id)
            if row is not None and not Path(row.path).exists():
                # The directory vanished outside the service; drop the row.
                DatasetRepository(session).delete(dataset_id)
                row = None
            session.commit()
            return row
