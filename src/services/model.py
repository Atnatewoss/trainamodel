"""ModelService — manages trained models and inference.

Responsibilities:
  - List, get, delete models
  - Run predictions (loads TAMModel)
  - Serve training curve plots
  - Create models from metadata (get-or-create semantics)
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

from src.common.config import MODELS_DIR


class ModelNotFoundError(Exception):
    """Raised when a model ID does not exist."""


class ModelMetadataConflictError(Exception):
    """Raised when trying to create a model that exists with different metadata."""


class ModelService:
    def __init__(self, base_dir: Path | None = None):
        self._dir = base_dir or MODELS_DIR

    def list(self) -> list[dict]:
        """Return all models as summary dicts."""
        models = []
        if not self._dir.exists():
            return models
        for d in sorted(self._dir.iterdir()):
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

        Raises ModelNotFoundError if not found.
        """
        meta_path = self._dir / model_id / "metadata.json"
        if not meta_path.exists():
            raise ModelNotFoundError(f"Model not found: {model_id}")
        return json.loads(meta_path.read_text())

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
        """Delete a model directory.

        Raises ModelNotFoundError if not found.
        """
        model_dir = self._dir / model_id
        if not model_dir.exists():
            raise ModelNotFoundError(f"Model not found: {model_id}")
        shutil.rmtree(model_dir)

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
        return metadata
