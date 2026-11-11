"""Tests for TrainingService."""

import json
import pytest
from pathlib import Path

from src.services.training import TrainingService, TrainingNotFoundError, DatasetNotFoundError


@pytest.fixture
def tmp_tam(tmp_path):
    """Create temporary TAM directories."""
    ds_dir = tmp_path / "datasets"
    models_dir = tmp_path / "models"
    ds_dir.mkdir()
    models_dir.mkdir()
    return ds_dir, models_dir


@pytest.fixture
def svc(tmp_tam, session_factory):
    ds_dir, models_dir = tmp_tam
    return TrainingService(models_dir=models_dir, datasets_dir=ds_dir, session_factory=session_factory)


def _make_dataset(ds_dir: Path, dataset_id: str):
    """Create a fake dataset entry with metadata."""
    ds = ds_dir / dataset_id
    ds.mkdir(parents=True, exist_ok=True)
    meta = {
        "id": dataset_id,
        "name": "Test",
        "source_path": str(ds / "data.csv"),
        "num_rows": 100,
        "task_type": "classification",
    }
    (ds / "metadata.json").write_text(json.dumps(meta, indent=2))
    return meta


class TestTrainingServiceList:
    def test_empty(self, svc):
        assert svc.list() == []

    def test_returns_models(self, svc, tmp_tam):
        ds_dir, models_dir = tmp_tam
        model = models_dir / "model1"
        model.mkdir()
        meta = {"dataset_name": "Test", "task_type": "classification", "model_class": "TabularClassifier"}
        (model / "metadata.json").write_text(json.dumps(meta))
        result = svc.list()
        assert len(result) == 1
        assert result[0]["id"] == "model1"


class TestTrainingServiceGet:
    def test_returns_metadata(self, svc, tmp_tam):
        _, models_dir = tmp_tam
        model = models_dir / "model1"
        model.mkdir()
        meta = {"dataset_name": "Test", "task_type": "classification"}
        (model / "metadata.json").write_text(json.dumps(meta))
        result = svc.get("model1")
        assert result["dataset_name"] == "Test"

    def test_raises_on_missing(self, svc):
        with pytest.raises(TrainingNotFoundError):
            svc.get("nonexistent")


class TestTrainingServiceDelete:
    def test_deletes_model(self, svc, tmp_tam):
        _, models_dir = tmp_tam
        model = models_dir / "model1"
        model.mkdir()
        (model / "metadata.json").write_text("{}")
        svc.delete("model1")
        assert not model.exists()

    def test_raises_on_missing(self, svc):
        with pytest.raises(TrainingNotFoundError):
            svc.delete("nonexistent")


class TestTrainingServiceResolveDataset:
    def test_resolves_existing(self, svc, tmp_tam):
        ds_dir, _ = tmp_tam
        _make_dataset(ds_dir, "ds1")
        source = svc._resolve_dataset_source("ds1")
        assert "ds1" in source or source.endswith("data.csv")

    def test_raises_on_missing(self, svc):
        with pytest.raises(DatasetNotFoundError):
            svc._resolve_dataset_source("nonexistent")
