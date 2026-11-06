"""TAMModel - Main client class for loading and running inference."""

import json
from pathlib import Path
from typing import Any

import torch

from src.trainer.models import TabularClassifier, TabularRegressor


CLASSIFICATION_TASKS = {"classification", "image_classification", "text_classification", "audio_classification"}


class TAMModel:
    """Client for loading and running inference with trained TAM models."""

    def __init__(self, model_dir: str | Path):
        self.model_dir = Path(model_dir)
        self._model = None
        self._metadata = None

    @classmethod
    def load(cls, model_dir: str | Path) -> "TAMModel":
        """Load a trained model from a directory.

        Args:
            model_dir: Path to the model directory containing model.pt and metadata.json

        Returns:
            TAMModel instance ready for inference
        """
        instance = cls(model_dir)
        instance._load_metadata()
        instance._load_model()
        return instance

    def _load_metadata(self):
        """Load model metadata from metadata.json."""
        meta_path = self.model_dir / "metadata.json"
        if not meta_path.exists():
            raise FileNotFoundError(f"Metadata not found: {meta_path}")

        with open(meta_path) as f:
            self._metadata = json.load(f)

    def _load_model(self):
        """Load the PyTorch model from model.pt."""
        model_path = self.model_dir / "model.pt"
        if not model_path.exists():
            raise FileNotFoundError(f"Model weights not found: {model_path}")

        model_class_name = self._metadata["model_class"]
        num_features = self._metadata["num_features"]
        num_classes = self._metadata.get("num_classes")

        if model_class_name == "TabularClassifier":
            self._model = TabularClassifier(num_features, num_classes)
        elif model_class_name == "TabularRegressor":
            self._model = TabularRegressor(num_features)
        else:
            raise ValueError(f"Unknown model class: {model_class_name}")

        state_dict = torch.load(model_path, map_location="cpu", weights_only=True)
        self._model.load_state_dict(state_dict)
        self._model.eval()

    def info(self) -> dict[str, Any]:
        """Get model metadata.

        Returns:
            Dictionary with model information
        """
        return dict(self._metadata)

    def predict(self, inputs: dict[str, Any] | list[dict[str, Any]]) -> dict[str, Any] | list[dict[str, Any]]:
        """Run prediction on input data.

        Args:
            inputs: Single input dict or list of input dicts

        Returns:
            Single result dict or list of result dicts
        """
        single = not isinstance(inputs, list)
        if single:
            inputs = [inputs]

        results = []
        for inp in inputs:
            result = self._predict_single(inp)
            results.append(result)

        return results[0] if single else results

    def _predict_single(self, inputs: dict[str, Any]) -> dict[str, Any]:
        """Run prediction on a single input."""
        self._validate_inputs(inputs)

        tensor = self._prepare_input_tensor(inputs)

        with torch.no_grad():
            output = self._model(tensor)

        return self._process_output(output)

    def _validate_inputs(self, inputs: dict[str, Any]):
        """Validate that inputs contain required features."""
        target_col = self._metadata.get("target_column")
        label_map = self._metadata.get("label_map") or {}

        for col in inputs:
            if col == target_col:
                continue
            if col in label_map:
                continue

    def _prepare_input_tensor(self, inputs: dict[str, Any]) -> torch.Tensor:
        """Convert input dict to tensor."""
        label_map = self._metadata.get("label_map") or {}
        target_col = self._metadata.get("target_column")

        features = []
        for col, val in inputs.items():
            if col == target_col:
                continue
            if col in label_map and isinstance(val, str):
                val = label_map[col].get(val, 0)
            features.append(float(val))

        return torch.tensor([features], dtype=torch.float32)

    def _process_output(self, output: torch.Tensor) -> dict[str, Any]:
        """Process model output into result dict."""
        task_type = self._metadata["task_type"]
        is_classification = task_type in CLASSIFICATION_TASKS

        if is_classification:
            probs = torch.softmax(output, dim=1)
            pred_idx = probs.argmax(dim=1).item()
            confidence = probs[0, pred_idx].item()

            label_map = self._metadata.get("label_map", {})
            target_col = self._metadata.get("target_column", "label")
            # Older tabular metadata stores target labels as a flat mapping,
            # while categorical feature encodings are nested by column.
            if label_map and all(isinstance(value, int) for value in label_map.values()):
                idx_to_label = {value: key for key, value in label_map.items()}
            else:
                idx_to_label = {
                    value: key
                    for key, value in label_map.get(target_col, {}).items()
                }
            pred_label = idx_to_label.get(pred_idx, str(pred_idx))

            return {"prediction": pred_label, "confidence": round(confidence, 4)}
        else:
            pred_value = output.item()
            return {"prediction": round(pred_value, 6)}
