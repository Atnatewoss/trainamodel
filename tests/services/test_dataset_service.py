"""Tests for DatasetService."""

import json
import pytest
from pathlib import Path

from src.services.dataset import DatasetService, DatasetNotFoundError


@pytest.fixture
def tmp_tam(tmp_path):
    """Create a temporary TAM datasets directory with sample data."""
    ds_dir = tmp_path / "datasets"
    ds_dir.mkdir()
    return ds_dir


@pytest.fixture
def svc(tmp_tam, session_factory):
    return DatasetService(base_dir=tmp_tam, session_factory=session_factory)


def _make_dataset(d: Path, dataset_id: str, name: str = "Test"):
    """Helper to create a fake dataset directory with metadata."""
    ds = d / dataset_id
    ds.mkdir(parents=True, exist_ok=True)
    meta = {
        "id": dataset_id,
        "name": name,
        "source_path": str(ds / "data.csv"),
        "num_rows": 100,
        "task_type": "classification",
        "size_bytes": 1024,
        "columns": [{"name": "col_a"}, {"name": "col_b"}],
        "created_at": "2025-01-01T00:00:00",
    }
    (ds / "metadata.json").write_text(json.dumps(meta, indent=2))
    (ds / "data.csv").write_text("col_a,col_b\n1,2\n")
    return meta


class TestDatasetServiceList:
    def test_empty(self, svc):
        assert svc.list() == []

    def test_returns_datasets(self, svc, tmp_tam):
        _make_dataset(tmp_tam, "ds1", "First")
        _make_dataset(tmp_tam, "ds2", "Second")
        result = svc.list()
        assert len(result) == 2
        ids = {r["id"] for r in result}
        assert ids == {"ds1", "ds2"}

    def test_ignores_files(self, svc, tmp_tam):
        (tmp_tam / "readme.txt").write_text("hi")
        assert svc.list() == []

    def test_ignores_dirs_without_metadata(self, svc, tmp_tam):
        (tmp_tam / "empty_ds").mkdir()
        assert svc.list() == []


class TestDatasetServiceGet:
    def test_returns_metadata(self, svc, tmp_tam):
        expected = _make_dataset(tmp_tam, "ds1")
        result = svc.get("ds1")
        assert result["id"] == "ds1"
        assert result["name"] == "Test"
        assert result["num_rows"] == 100

    def test_raises_on_missing(self, svc):
        with pytest.raises(DatasetNotFoundError):
            svc.get("nonexistent")


class TestDatasetServiceGetSourcePath:
    def test_returns_source_path(self, svc, tmp_tam):
        _make_dataset(tmp_tam, "ds1")
        path = svc.get_source_path("ds1")
        assert path.endswith("data.csv")

    def test_raises_on_missing(self, svc):
        with pytest.raises(DatasetNotFoundError):
            svc.get_source_path("nonexistent")


class TestDatasetServiceDelete:
    def test_deletes_dataset(self, svc, tmp_tam):
        _make_dataset(tmp_tam, "ds1")
        assert (tmp_tam / "ds1").exists()
        svc.delete("ds1")
        assert not (tmp_tam / "ds1").exists()

    def test_raises_on_missing(self, svc):
        with pytest.raises(DatasetNotFoundError):
            svc.delete("nonexistent")
