"""ModelService — manages trained models and inference.

Responsibilities:
  - List, get, delete models
  - Run predictions (loads TAMModel)
  - Serve training curve plots
  - Create models from metadata (get-or-create semantics)

Persistence:
  - Structured metadata lives in the database (default SQLite under TAM_HOME,
    configurable with TAM_DATABASE_URL).
  - model.pt, metadata.json, and training_curves.png stay in the model
    directory on the filesystem; they are the artifact contract consumed by
    TAMModel, Trainer fine-tuning, hf_pull.py, and generated clients. The
    idempotent JSON sync in src/db/sync.py reconciles them into the database.
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

from src.common.config import MODELS_DIR
from src.db.config import get_session_factory
from src.db.repositories import ModelRepository, model_metadata
from src.db.sync import sync_models


class ModelNotFoundError(Exception):
    """Raised when a model ID does not exist."""


class ModelMetadataConflictError(Exception):
    """Raised when trying to create a model that exists with different metadata."""


class ModelService:
    def __init__(self, base_dir: Path | None = None, session_factory=None):
        self._dir = base_dir or MODELS_DIR
        self._sessions = session_factory or get_session_factory()

    def list(self) -> list[dict]:
        """Return all models as summary dicts."""
        with self._sessions() as session:
            sync_models(session, self._dir)
            rows = ModelRepository(session).list()
            session.commit()
            return [
                {
                    "id": row.id,
                    "name": row.dataset_name or row.id,
                    "task_type": row.task_type,
                    "model_class": row.model_class,
                    "optimizer": row.optimizer,
                    "epochs": row.epochs,
                    "created_at": row.created_at,
                    "init_mode": row.init_mode or "scratch",
                    "base_model_id": row.base_model_id,
                }
                for row in rows
            ]

    def get(self, model_id: str) -> dict:
        """Return full metadata for a model.

        Raises ModelNotFoundError if not found.
        """
        row = self._get_row(model_id)
        if row is None:
            raise ModelNotFoundError(f"Model not found: {model_id}")
        return model_metadata(row)

    def predict(self, model_id: str, inputs: dict | list[dict]) -> dict | list[dict]:
        """Run prediction on a trained model.

        Args:
            model_id: Model ID from ~/.tam/models/.
            inputs: Single feature dict or list of feature dicts for batch prediction.

        Returns:
            Single result dict or list of result dicts, matching the structure
            returned by TAMModel.predict().

        Raises ModelNotFoundError if model directory or metadata is missing.
        """
        from src.client.base import TAMModel

        model_dir = self._dir / model_id
        if not model_dir.exists():
            raise ModelNotFoundError(f"Model not found: {model_id}")

        model = TAMModel.load(model_dir)
        return model.predict(inputs)

    def get_plot_path(self, model_id: str) -> Path:
        """Return the path to the training curves plot.

        Raises ModelNotFoundError if model or plot is missing.
        """
        plot_path = self._dir / model_id / "training_curves.png"
        if not plot_path.exists():
            raise ModelNotFoundError(f"Plot not found for model: {model_id}")
        return plot_path

    def delete(self, model_id: str) -> None:
        """Delete a model directory and its database row.

        Raises ModelNotFoundError if not found.
        """
        model_dir = self._dir / model_id
        if not model_dir.exists():
            raise ModelNotFoundError(f"Model not found: {model_id}")
        shutil.rmtree(model_dir)
        with self._sessions() as session:
            ModelRepository(session).delete(model_id)
            session.commit()

    def create(self, model_id: str, metadata: dict) -> dict:
        """Create a model entry with get-or-create semantics.

        If the model already exists with matching metadata, return existing.
        If it exists with different metadata, raise ModelMetadataConflictError.
        If it doesn't exist, create it.

        Returns the model metadata dict.
        """
        model_dir = self._dir / model_id
        meta_path = model_dir / "metadata.json"

        if meta_path.exists():
            existing = json.loads(meta_path.read_text())
            if existing == metadata:
                return existing
            raise ModelMetadataConflictError(
                f"Model '{model_id}' already exists with different metadata. "
                "Delete it first or use a different name."
            )

        model_dir.mkdir(parents=True, exist_ok=True)
        meta_path.write_text(json.dumps(metadata, indent=2))
        with self._sessions() as session:
            sync_models(session, self._dir, only=[model_id])
            session.commit()
        return metadata

    def _get_row(self, model_id: str):
        """Return the model row, reconciling its JSON artifact first."""
        with self._sessions() as session:
            sync_models(session, self._dir, only=[model_id])
            row = ModelRepository(session).get(model_id)
            if row is not None and not Path(row.path).exists():
                # The directory vanished outside the service; drop the row.
                ModelRepository(session).delete(model_id)
                row = None
            session.commit()
            return row
