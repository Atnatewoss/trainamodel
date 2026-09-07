"""Python client template for TAM models."""

PYTHON_TEMPLATE = '''"""Auto-generated TAM client for {{ model_name }}."""

import json
from pathlib import Path
from typing import Any

import torch


CLASSIFICATION_TASKS = {"classification", "image_classification", "text_classification", "audio_classification"}


class TAMModel:
    """Client for running inference with a trained TAM model."""

    def __init__(self, model_dir: str | Path):
        self.model_dir = Path(model_dir)
        self._model = None
        self._metadata = None

    @classmethod
    def load(cls, model_dir: str | Path) -> "TAMModel":
        """Load a trained model from a directory."""
        instance = cls(model_dir)
        instance._load_metadata()
        instance._load_model()
        return instance

    def _load_metadata(self):
        meta_path = self.model_dir / "metadata.json"
        if not meta_path.exists():
            raise FileNotFoundError(f"Metadata not found: {meta_path}")
        with open(meta_path) as f:
            self._metadata = json.load(f)

    def _load_model(self):
        model_path = self.model_dir / "model.pt"
        if not model_path.exists():
            raise FileNotFoundError(f"Model weights not found: {model_path}")

        {% if task_type in ["classification", "image_classification", "text_classification", "audio_classification"] %}
        from torch import nn

        class Model(nn.Module):
            def __init__(self, num_features, num_classes):
                super().__init__()
                self.layers = nn.Sequential(
                    nn.Linear(num_features, 128),
                    nn.ReLU(),
                    nn.BatchNorm1d(128),
                    nn.Dropout(0.3),
                    nn.Linear(128, 64),
                    nn.ReLU(),
                    nn.BatchNorm1d(64),
                    nn.Dropout(0.3),
                    nn.Linear(64, num_classes),
                )

            def forward(self, x):
                return self.layers(x)

        self._model = Model(self._metadata["num_features"], self._metadata["num_classes"])
        {% else %}
        from torch import nn

        class Model(nn.Module):
            def __init__(self, num_features):
                super().__init__()
                self.layers = nn.Sequential(
                    nn.Linear(num_features, 128),
                    nn.ReLU(),
                    nn.BatchNorm1d(128),
                    nn.Dropout(0.3),
                    nn.Linear(128, 64),
                    nn.ReLU(),
                    nn.BatchNorm1d(64),
                    nn.Dropout(0.3),
                    nn.Linear(64, 1),
                )

            def forward(self, x):
                return self.layers(x)

        self._model = Model(self._metadata["num_features"])
        {% endif %}

        state_dict = torch.load(model_path, map_location="cpu", weights_only=True)
        self._model.load_state_dict(state_dict)
        self._model.eval()

    def info(self) -> dict[str, Any]:
        """Get model metadata."""
        return dict(self._metadata)

    def predict(self, inputs: dict[str, Any] | list[dict[str, Any]]) -> dict[str, Any] | list[dict[str, Any]]:
        """Run prediction on input data."""
        single = not isinstance(inputs, list)
        if single:
            inputs = [inputs]

        results = [self._predict_single(inp) for inp in inputs]
        return results[0] if single else results

    def _predict_single(self, inputs: dict[str, Any]) -> dict[str, Any]:
        tensor = self._prepare_input_tensor(inputs)
        with torch.no_grad():
            output = self._model(tensor)
        return self._process_output(output)

    def _prepare_input_tensor(self, inputs: dict[str, Any]) -> torch.Tensor:
        label_map = self._metadata.get("label_map", {})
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
        task_type = self._metadata["task_type"]
        is_classification = task_type in CLASSIFICATION_TASKS

        if is_classification:
            probs = torch.softmax(output, dim=1)
            pred_idx = probs.argmax(dim=1).item()
            confidence = probs[0, pred_idx].item()

            label_map = self._metadata.get("label_map", {})
            target_col = self._metadata.get("target_column", "label")
            idx_to_label = {v: k for k, v in label_map.get(target_col, {}).items()}
            pred_label = idx_to_label.get(pred_idx, str(pred_idx))

            return {"prediction": pred_label, "confidence": round(confidence, 4)}
        else:
            return {"prediction": round(output.item(), 6)}


if __name__ == "__main__":
    model = TAMModel.load("{{ model_path }}")
    print("Model loaded:", model.info())
    print("Example prediction:", model.predict({{ example_input }}))
'''
