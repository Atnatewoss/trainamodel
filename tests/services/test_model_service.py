"""Tests for ModelService."""

import json
import pytest
from pathlib import Path

from src.services.model import ModelService, ModelNotFoundError, ModelMetadataConflictError


@pytest.fixture
def tmp_tam(tmp_path):
    """Create a temporary TAM models directory."""
    models_dir = tmp_path / "models"
    models_dir.mkdir()
    return models_dir


@pytest.fixture
def svc(tmp_tam, session_factory):
    return ModelService(base_dir=tmp_tam, session_factory=session_factory)


def _make_model(d: Path, model_id: str, extra: dict | None = None):
    """Helper to create a fake model directory with metadata."""
    model_dir = d / model_id
    model_dir.mkdir(parents=True, exist_ok=True)
    meta = {
        "dataset_name": "Test",
        "task_type": "classification",
        "model_class": "TabularClassifier",
        "optimizer": "adam",
        "epochs": 10,
        "created_at": "2025-01-01T00:00:00",
    }
    if extra:
        meta.update(extra)
    (model_dir / "metadata.json").write_text(json.dumps(meta, indent=2))
    return meta


class TestModelServiceList:
    def test_empty(self, svc):
        assert svc.list() == []

    def test_returns_models(self, svc, tmp_tam):
        _make_model(tmp_tam, "m1")
        _make_model(tmp_tam, "m2")
        result = svc.list()
        assert len(result) == 2
        ids = {r["id"] for r in result}
        assert ids == {"m1", "m2"}

    def test_ignores_dirs_without_metadata(self, svc, tmp_tam):
        (tmp_tam / "empty").mkdir()
        assert svc.list() == []


class TestModelServiceGet:
    def test_returns_metadata(self, svc, tmp_tam):
        expected = _make_model(tmp_tam, "m1")
        result = svc.get("m1")
        assert result["dataset_name"] == "Test"

    def test_raises_on_missing(self, svc):
        with pytest.raises(ModelNotFoundError):
            svc.get("nonexistent")


class TestModelServiceDelete:
    def test_deletes_model(self, svc, tmp_tam):
        _make_model(tmp_tam, "m1")
        svc.delete("m1")
        assert not (tmp_tam / "m1").exists()

    def test_raises_on_missing(self, svc):
        with pytest.raises(ModelNotFoundError):
            svc.delete("nonexistent")


class TestModelServiceGetPlotPath:
    def test_returns_plot_path(self, svc, tmp_tam):
        model_dir = tmp_tam / "m1"
        model_dir.mkdir()
        (model_dir / "training_curves.png").write_bytes(b"fake")
        path = svc.get_plot_path("m1")
        assert path.name == "training_curves.png"

    def test_raises_when_no_plot(self, svc, tmp_tam):
        _make_model(tmp_tam, "m1")
        with pytest.raises(ModelNotFoundError):
            svc.get_plot_path("m1")


class TestModelServiceCreate:
    def test_creates_new_model(self, svc, tmp_tam):
        meta = {"name": "test", "task": "classification"}
        result = svc.create("m1", meta)
        assert result == meta
        assert (tmp_tam / "m1" / "metadata.json").exists()

    def test_returns_existing_if_metadata_matches(self, svc, tmp_tam):
        meta = {"name": "test", "task": "classification"}
        svc.create("m1", meta)
        result = svc.create("m1", meta)
        assert result == meta

    def test_raises_on_metadata_conflict(self, svc, tmp_tam):
        svc.create("m1", {"name": "v1"})
        with pytest.raises(ModelMetadataConflictError):
            svc.create("m1", {"name": "v2"})


# ---------------------------------------------------------------------------
# Helpers for predict tests - train a tiny real model into a temp directory
# ---------------------------------------------------------------------------

def _train_tiny(tmp_path, csv_name: str, target: str) -> tuple:
    """Train a 1-epoch model and return (model_id, models_dir)."""
    from pathlib import Path as _Path
    from src.dataset import Dataset
    from src.trainer import Trainer
    from src.common.config import MODELS_DIR

    src = _Path(__file__).resolve().parent.parent.parent / "datasets" / csv_name
    ds = Dataset(str(src), target_column=target).load()

    # Train into the real MODELS_DIR so ModelService can find it
    trainer = Trainer(ds, epochs=1, batch_size=32, device="cpu")
    trainer.train()
    return ds.metadata.id, MODELS_DIR


class TestModelServicePredict:
    def test_regression_single(self, session_factory):
        model_id, models_dir = _train_tiny(None, "houses.csv", "price")
        svc = ModelService(base_dir=models_dir, session_factory=session_factory)
        result = svc.predict(model_id, {
            "sqft": 2000.0, "bedrooms": 3.0, "bathrooms": 2.0,
            "age_years": 10.0, "garage": 1.0,
        })
        assert isinstance(result, dict)
        assert "prediction" in result
        assert isinstance(result["prediction"], float)

    def test_classification_single(self, session_factory):
        model_id, models_dir = _train_tiny(None, "fruits.csv", "label")
        svc = ModelService(base_dir=models_dir, session_factory=session_factory)
        result = svc.predict(model_id, {"weight": 150.0, "size": 7.0, "sweetness": 8.0})
        assert isinstance(result, dict)
        assert "prediction" in result
        assert "confidence" in result
        assert 0.0 <= result["confidence"] <= 1.0

    def test_batch_prediction(self, session_factory):
        model_id, models_dir = _train_tiny(None, "houses.csv", "price")
        svc = ModelService(base_dir=models_dir, session_factory=session_factory)
        inputs = [
            {"sqft": 1500.0, "bedrooms": 2.0, "bathrooms": 1.0, "age_years": 20.0, "garage": 0.0},
            {"sqft": 3000.0, "bedrooms": 4.0, "bathrooms": 3.0, "age_years": 5.0, "garage": 2.0},
        ]
        results = svc.predict(model_id, inputs)
        assert isinstance(results, list)
        assert len(results) == 2
        for r in results:
            assert "prediction" in r

    def test_unknown_model_raises(self, session_factory):
        svc = ModelService(session_factory=session_factory)
        with pytest.raises(ModelNotFoundError):
            svc.predict("nonexistent-model-id-xyz", {"x": 1.0})
