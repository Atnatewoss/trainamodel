"""DatasetService — manages datasets in ~/.tam/datasets/.

Responsibilities:
  - List, get, and delete datasets
  - Resolve dataset source paths for training

Filesystem layout:
  ~/.tam/datasets/{id}/
    metadata.json
    *.csv / *.json / ...
"""

import json
import shutil
from pathlib import Path

from src.common.config import DATASETS_DIR


class DatasetNotFoundError(Exception):
    """Raised when a dataset ID does not exist."""


class DatasetService:
    def __init__(self, base_dir: Path | None = None):
        self._dir = base_dir or DATASETS_DIR

    def list(self) -> list[dict]:
        """Return all datasets as summary dicts."""
        datasets = []
        if not self._dir.exists():
            return datasets
        for d in sorted(self._dir.iterdir()):
            if not d.is_dir():
                continue
            meta_path = d / "metadata.json"
            if meta_path.exists():
                meta = json.loads(meta_path.read_text())
                datasets.append({
                    "id": meta.get("id", d.name),
                    "name": meta.get("name", d.name),
                    "source_path": meta.get("source_path", ""),
                    "num_rows": meta.get("num_rows"),
                    "task_type": meta.get("task_type"),
                    "size_bytes": meta.get("size_bytes", 0),
                    "columns": [c.get("name", "") for c in meta.get("columns", [])],
                    "created_at": meta.get("created_at", ""),
                })
        return datasets

    def get(self, dataset_id: str) -> dict:
        """Return full metadata for a dataset.

        Raises DatasetNotFoundError if not found.
        """
        meta_path = self._dir / dataset_id / "metadata.json"
        if not meta_path.exists():
            raise DatasetNotFoundError(f"Dataset not found: {dataset_id}")
        return json.loads(meta_path.read_text())

    def get_source_path(self, dataset_id: str) -> str:
        """Return the source_path for a dataset, used to feed into Trainer.

        Raises DatasetNotFoundError if not found.
        """
        meta = self.get(dataset_id)
        return meta.get("source_path", str(self._dir / dataset_id))

    def delete(self, dataset_id: str) -> None:
        """Delete a dataset directory.

        Raises DatasetNotFoundError if not found.
        """
        dataset_dir = self._dir / dataset_id
        if not dataset_dir.exists():
            raise DatasetNotFoundError(f"Dataset not found: {dataset_id}")
        shutil.rmtree(dataset_dir)
