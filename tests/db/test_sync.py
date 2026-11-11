"""Tests for the idempotent JSON metadata -> database reconciliation."""

import json

from src.db.repositories import DatasetRepository, ModelRepository
from src.db.sync import sync_datasets, sync_models


def _write_meta(directory, meta: dict) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "metadata.json").write_text(json.dumps(meta, indent=2))


def _dataset_meta(dataset_id: str, **overrides) -> dict:
    meta = {
        "id": dataset_id,
        "name": "Test " + dataset_id,
        "data_type": "tabular",
        "task_type": "classification",
        "num_rows": 10,
        "columns": [{"name": "a"}, {"name": "b"}],
        "source_path": f"/tam/datasets/{dataset_id}/data.csv",
        "size_bytes": 256,
        "created_at": "2025-01-01T00:00:00",
    }
    meta.update(overrides)
    return meta


class TestDatasetSync:
    def test_imports_existing_json_metadata(self, session_factory, tmp_path):
        base = tmp_path / "datasets"
        _write_meta(base / "ds1", _dataset_meta("ds1"))
        with session_factory() as session:
            assert sync_datasets(session, base) == 1
            session.commit()
        with session_factory() as session:
            row = DatasetRepository(session).get("ds1")
            assert row.name == "Test ds1"
            assert row.source_path.endswith("data.csv")
            assert row.path == str(base / "ds1")

    def test_ignores_files_and_dirs_without_metadata(self, session_factory, tmp_path):
        base = tmp_path / "datasets"
        base.mkdir()
        (base / "readme.txt").write_text("hi")
        (base / "empty").mkdir()
        with session_factory() as session:
            assert sync_datasets(session, base) == 0
            session.commit()

    def test_skips_corrupt_metadata_without_failing(self, session_factory, tmp_path):
        base = tmp_path / "datasets"
        base.mkdir()
        good = base / "good"
        good.mkdir()
        (good / "metadata.json").write_text(json.dumps(_dataset_meta("good")))
        corrupt = base / "corrupt"
        corrupt.mkdir()
        (corrupt / "metadata.json").write_text("{ not json")
        with session_factory() as session:
            assert sync_datasets(session, base) == 1
            session.commit()
        with session_factory() as session:
            assert DatasetRepository(session).get("corrupt") is None
            assert DatasetRepository(session).get("good") is not None

    def test_is_idempotent(self, session_factory, tmp_path):
        base = tmp_path / "datasets"
        _write_meta(base / "ds1", _dataset_meta("ds1"))
        for _ in range(3):
            with session_factory() as session:
                assert sync_datasets(session, base) == 1
                session.commit()
        with session_factory() as session:
            assert len(DatasetRepository(session).list()) == 1

    def test_is_resumable_when_new_directories_appear(self, session_factory, tmp_path):
        base = tmp_path / "datasets"
        _write_meta(base / "ds1", _dataset_meta("ds1"))
        with session_factory() as session:
            sync_datasets(session, base)
            session.commit()
        _write_meta(base / "ds2", _dataset_meta("ds2"))
        with session_factory() as session:
            assert sync_datasets(session, base) == 2
            session.commit()
        with session_factory() as session:
            assert {row.id for row in DatasetRepository(session).list()} == {"ds1", "ds2"}

    def test_drops_rows_for_removed_directories(self, session_factory, tmp_path):
        base = tmp_path / "datasets"
        _write_meta(base / "ds1", _dataset_meta("ds1"))
        _write_meta(base / "ds2", _dataset_meta("ds2"))
        with session_factory() as session:
            sync_datasets(session, base)
            session.commit()
        import shutil

        shutil.rmtree(base / "ds1")
        with session_factory() as session:
            assert sync_datasets(session, base) == 1
            session.commit()
        with session_factory() as session:
            assert {row.id for row in DatasetRepository(session).list()} == {"ds2"}

    def test_scoped_sync_updates_one_dataset(self, session_factory, tmp_path):
        base = tmp_path / "datasets"
        _write_meta(base / "ds1", _dataset_meta("ds1"))
        with session_factory() as session:
            sync_datasets(session, base)
            session.commit()
        _write_meta(base / "ds1", _dataset_meta("ds1", name="Renamed"))
        with session_factory() as session:
            sync_datasets(session, base, only=["ds1"])
            session.commit()
        with session_factory() as session:
            assert DatasetRepository(session).get("ds1").name == "Renamed"


class TestModelSync:
    def test_imports_trainer_shaped_metadata(self, session_factory, tmp_path):
        base = tmp_path / "models"
        _write_meta(
            base / "abc123",
            {
                "dataset_id": "abc123",
                "dataset_name": "fruits",
                "task_type": "classification",
                "model_class": "TabularClassifier",
                "num_features": 3,
                "num_classes": 2,
                "label_map": {"apple": 0, "pear": 1},
                "init_mode": "scratch",
                "epochs": 10,
                "batch_size": 32,
                "lr": 0.001,
                "optimizer": "adam",
                "history": {"train_loss": [1.0, 0.5]},
                "test": {"loss": 0.4, "accuracy": 0.9},
                "created_at": "2025-01-01T00:00:00",
            },
        )
        with session_factory() as session:
            assert sync_models(session, base) == 1
            session.commit()
        with session_factory() as session:
            row = ModelRepository(session).get("abc123")
            assert row.dataset_name == "fruits"
            assert row.label_map == {"apple": 0, "pear": 1}
            assert row.history["train_loss"] == [1.0, 0.5]
            assert row.path == str(base / "abc123")

    def test_imports_hf_pull_shaped_metadata(self, session_factory, tmp_path):
        base = tmp_path / "models"
        _write_meta(
            base / "hf_owner_model",
            {
                "id": "hf_owner_model",
                "dataset_name": "owner/model",
                "task_type": "unknown",
                "model_class": "transformers",
                "hf_model_id": "owner/model",
                "tam_compatible": False,
                "size_bytes": 4096,
                "created_at": "2025-01-01T00:00:00",
            },
        )
        with session_factory() as session:
            sync_models(session, base)
            session.commit()
        with session_factory() as session:
            row = ModelRepository(session).get("hf_owner_model")
            assert row.hf_model_id == "owner/model"
            assert row.tam_compatible is False

    def test_missing_dir_is_a_noop(self, session_factory, tmp_path):
        with session_factory() as session:
            assert sync_models(session, tmp_path / "does-not-exist") == 0
            session.commit()
