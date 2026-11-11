"""Database-backed service behavior: compatibility and a second database."""

import json

from src.db.config import create_database_engine, get_session_factory, run_migrations
from src.services.dataset import DatasetService, DatasetNotFoundError
from src.services.model import ModelMetadataConflictError, ModelNotFoundError, ModelService
from src.services.training import TrainingNotFoundError, TrainingService


def _write_dataset(base, dataset_id: str) -> dict:
    directory = base / dataset_id
    directory.mkdir(parents=True, exist_ok=True)
    meta = {
        "id": dataset_id,
        "name": "Test " + dataset_id,
        "source_path": str(directory / "data.csv"),
        "num_rows": 42,
        "task_type": "classification",
        "size_bytes": 100,
        "columns": [{"name": "a"}],
        "created_at": "2025-01-01T00:00:00",
    }
    (directory / "metadata.json").write_text(json.dumps(meta))
    return meta


def _write_model(base, model_id: str) -> dict:
    directory = base / model_id
    directory.mkdir(parents=True, exist_ok=True)
    meta = {
        "dataset_name": "Test " + model_id,
        "task_type": "classification",
        "model_class": "TabularClassifier",
        "optimizer": "adam",
        "epochs": 5,
        "created_at": "2025-01-01T00:00:00",
    }
    (directory / "metadata.json").write_text(json.dumps(meta))
    return meta


class TestDatasetServiceWithDatabase:
    def test_list_and_get(self, tmp_path, session_factory):
        base = tmp_path / "datasets"
        _write_dataset(base, "ds1")
        svc = DatasetService(base_dir=base, session_factory=session_factory)
        listed = svc.list()
        assert [item["id"] for item in listed] == ["ds1"]
        assert listed[0]["columns"] == ["a"]
        assert svc.get("ds1")["num_rows"] == 42

    def test_metadata_written_outside_the_service_becomes_visible(self, tmp_path, session_factory):
        """Routes, hf_pull.py, and manual edits write JSON directly; the
        service must still see them (reconcile on read)."""
        base = tmp_path / "datasets"
        svc = DatasetService(base_dir=base, session_factory=session_factory)
        assert svc.list() == []
        _write_dataset(base, "external_writer")
        assert [item["id"] for item in svc.list()] == ["external_writer"]

    def test_delete_removes_directory_and_row(self, tmp_path, session_factory):
        base = tmp_path / "datasets"
        _write_dataset(base, "ds1")
        svc = DatasetService(base_dir=base, session_factory=session_factory)
        svc.delete("ds1")
        assert not (base / "ds1").exists()
        assert svc.list() == []
        try:
            svc.get("ds1")
            raise AssertionError("expected DatasetNotFoundError")
        except DatasetNotFoundError:
            pass

    def test_get_source_path(self, tmp_path, session_factory):
        base = tmp_path / "datasets"
        _write_dataset(base, "ds1")
        svc = DatasetService(base_dir=base, session_factory=session_factory)
        assert svc.get_source_path("ds1").endswith("data.csv")


class TestModelServiceWithDatabase:
    def test_list_get_delete(self, tmp_path, session_factory):
        base = tmp_path / "models"
        _write_model(base, "m1")
        svc = ModelService(base_dir=base, session_factory=session_factory)
        assert [item["id"] for item in svc.list()] == ["m1"]
        assert svc.get("m1")["dataset_name"] == "Test m1"
        svc.delete("m1")
        assert svc.list() == []
        try:
            svc.get("m1")
            raise AssertionError("expected ModelNotFoundError")
        except ModelNotFoundError:
            pass

    def test_create_write_through(self, tmp_path, session_factory):
        base = tmp_path / "models"
        svc = ModelService(base_dir=base, session_factory=session_factory)
        meta = {"dataset_name": "test", "task_type": "classification"}
        assert svc.create("m1", meta) == meta
        # JSON artifact and database row both exist.
        assert json.loads((base / "m1" / "metadata.json").read_text()) == meta
        assert svc.get("m1")["dataset_name"] == "test"
        assert svc.get("m1")["task_type"] == "classification"

    def test_create_conflict_semantics_preserved(self, tmp_path, session_factory):
        base = tmp_path / "models"
        svc = ModelService(base_dir=base, session_factory=session_factory)
        svc.create("m1", {"dataset_name": "v1"})
        assert svc.create("m1", {"dataset_name": "v1"}) == {"dataset_name": "v1"}
        try:
            svc.create("m1", {"dataset_name": "v2"})
            raise AssertionError("expected ModelMetadataConflictError")
        except ModelMetadataConflictError:
            pass


class TestTrainingServiceWithDatabase:
    def test_list_get_delete_match_model_service(self, tmp_path, session_factory):
        datasets_base = tmp_path / "datasets"
        models_base = tmp_path / "models"
        _write_dataset(datasets_base, "ds1")
        _write_model(models_base, "m1")
        svc = TrainingService(
            models_dir=models_base, datasets_dir=datasets_base, session_factory=session_factory
        )
        assert [item["id"] for item in svc.list()] == ["m1"]
        assert svc.get("m1")["dataset_name"] == "Test m1"
        svc.delete("m1")
        try:
            svc.get("m1")
            raise AssertionError("expected TrainingNotFoundError")
        except TrainingNotFoundError:
            pass

    def test_resolve_dataset_source(self, tmp_path, session_factory):
        datasets_base = tmp_path / "datasets"
        _write_dataset(datasets_base, "ds1")
        svc = TrainingService(
            models_dir=tmp_path / "models",
            datasets_dir=datasets_base,
            session_factory=session_factory,
        )
        assert svc._resolve_dataset_source("ds1").endswith("data.csv")


class TestSecondDatabase:
    def test_data_stays_in_its_own_database(self, tmp_path):
        """Configuring a second database via the URL isolates its data."""
        base_a = tmp_path / "datasets_a"
        base_b = tmp_path / "datasets_b"
        _write_dataset(base_a, "ds_a")
        _write_dataset(base_b, "ds_b")

        first_url = f"sqlite:///{tmp_path / 'first.db'}"
        second_url = f"sqlite:///{tmp_path / 'second.db'}"
        for url in (first_url, second_url):
            engine = create_database_engine(url)
            run_migrations(engine)
            engine.dispose()

        first = DatasetService(base_dir=base_a, session_factory=get_session_factory(first_url))
        second = DatasetService(base_dir=base_b, session_factory=get_session_factory(second_url))

        assert [item["id"] for item in first.list()] == ["ds_a"]
        assert [item["id"] for item in second.list()] == ["ds_b"]
        first.delete("ds_a")
        assert first.list() == []
        # The second database was never touched by the delete.
        assert [item["id"] for item in second.list()] == ["ds_b"]

    def test_tam_database_url_env_selects_the_database(self, tmp_path, monkeypatch):
        base = tmp_path / "datasets"
        _write_dataset(base, "env_ds")
        url = f"sqlite:///{tmp_path / 'env.db'}"
        monkeypatch.setenv("TAM_DATABASE_URL", url)
        svc = DatasetService(base_dir=base)
        assert [item["id"] for item in svc.list()] == ["env_ds"]
        assert (tmp_path / "env.db").exists()
        from src.db.config import dispose_engine

        dispose_engine(url)
