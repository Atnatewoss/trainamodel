"""Tests for declarative models, repositories, and transaction behavior."""

import pytest
from sqlalchemy.exc import IntegrityError

from src.db.models import DatasetRecord, ModelRecord, TrainingRunRecord
from src.db.repositories import (
    DatasetRepository,
    ModelRepository,
    TrainingRunRepository,
    dataset_metadata,
    model_metadata,
)


def _dataset_row(dataset_id: str = "ds1", **overrides) -> DatasetRecord:
    row = DatasetRecord(
        id=dataset_id,
        name="Test",
        data_type="tabular",
        task_type="classification",
        num_rows=100,
        columns=[{"name": "col_a"}, {"name": "col_b"}],
        source_path="/tmp/data.csv",
        path=f"/tam/datasets/{dataset_id}",
        size_bytes=1024,
        created_at="2025-01-01T00:00:00",
    )
    for key, value in overrides.items():
        setattr(row, key, value)
    return row


def _model_row(model_id: str = "m1", **overrides) -> ModelRecord:
    row = ModelRecord(
        id=model_id,
        dataset_id="ds1",
        dataset_name="Test",
        task_type="classification",
        model_class="TabularClassifier",
        epochs=10,
        optimizer="adam",
        path=f"/tam/models/{model_id}",
        created_at="2025-01-01T00:00:00",
    )
    for key, value in overrides.items():
        setattr(row, key, value)
    return row


class TestDatasetRepository:
    def test_upsert_and_get(self, session_factory):
        with session_factory() as session:
            DatasetRepository(session).upsert(_dataset_row())
            session.commit()
        with session_factory() as session:
            row = DatasetRepository(session).get("ds1")
            assert row is not None
            assert row.name == "Test"
            assert row.num_rows == 100

    def test_list_is_sorted_by_id(self, session_factory):
        with session_factory() as session:
            repo = DatasetRepository(session)
            repo.upsert(_dataset_row("b"))
            repo.upsert(_dataset_row("a"))
            session.commit()
        with session_factory() as session:
            assert [row.id for row in DatasetRepository(session).list()] == ["a", "b"]

    def test_upsert_updates_existing_row(self, session_factory):
        with session_factory() as session:
            DatasetRepository(session).upsert(_dataset_row())
            session.commit()
        with session_factory() as session:
            repo = DatasetRepository(session)
            row = repo.get("ds1")
            row.num_rows = 200
            repo.upsert(row)
            session.commit()
        with session_factory() as session:
            assert DatasetRepository(session).get("ds1").num_rows == 200

    def test_delete(self, session_factory):
        with session_factory() as session:
            DatasetRepository(session).upsert(_dataset_row())
            session.commit()
        with session_factory() as session:
            assert DatasetRepository(session).delete("ds1") is True
            session.commit()
        with session_factory() as session:
            assert DatasetRepository(session).get("ds1") is None

    def test_metadata_round_trip(self, session_factory):
        with session_factory() as session:
            DatasetRepository(session).upsert(_dataset_row())
            session.commit()
        with session_factory() as session:
            meta = dataset_metadata(DatasetRepository(session).get("ds1"))
        assert meta == {
            "id": "ds1",
            "name": "Test",
            "data_type": "tabular",
            "task_type": "classification",
            "num_rows": 100,
            "columns": [{"name": "col_a"}, {"name": "col_b"}],
            "target_column": None,
            "label_map": None,
            "source_path": "/tmp/data.csv",
            "created_at": "2025-01-01T00:00:00",
            "size_bytes": 1024,
        }


class TestModelRepository:
    def test_metadata_round_trip_includes_trainer_and_hf_keys(self, session_factory):
        row = _model_row(
            label_map={"a": 0, "b": 1},
            history={"train_loss": [1.0]},
            test={"loss": 0.5, "accuracy": 0.9},
            hf_model_id="owner/model",
            tam_compatible=False,
            size_bytes=2048,
        )
        with session_factory() as session:
            ModelRepository(session).upsert(row)
            session.commit()
        with session_factory() as session:
            meta = model_metadata(ModelRepository(session).get("m1"))
        assert meta["label_map"] == {"a": 0, "b": 1}
        assert meta["hf_model_id"] == "owner/model"
        assert meta["tam_compatible"] is False
        assert meta["test"]["accuracy"] == 0.9


class TestRelationshipsAndForeignKeys:
    def test_training_run_links_to_model_and_dataset(self, session_factory):
        with session_factory() as session:
            DatasetRepository(session).upsert(_dataset_row())
            ModelRepository(session).upsert(_model_row())
            TrainingRunRepository(session).add(
                TrainingRunRecord(
                    model_id="m1",
                    dataset_id="ds1",
                    status="done",
                    epochs=10,
                )
            )
            session.commit()
        with session_factory() as session:
            run = TrainingRunRepository(session).list()[0]
            assert run.model.id == "m1"
            assert run.dataset.id == "ds1"
            assert run.model.runs == [run]

    def test_foreign_key_rejects_missing_model(self, session_factory):
        with session_factory() as session:
            TrainingRunRepository(session).add(
                TrainingRunRecord(model_id="nope", status="done")
            )
            with pytest.raises(IntegrityError):
                session.commit()

    def test_deleting_model_cascades_to_runs(self, session_factory):
        with session_factory() as session:
            DatasetRepository(session).upsert(_dataset_row())
            ModelRepository(session).upsert(_model_row())
            TrainingRunRepository(session).add(TrainingRunRecord(model_id="m1", status="done"))
            session.commit()
        with session_factory() as session:
            ModelRepository(session).delete("m1")
            session.commit()
        with session_factory() as session:
            assert TrainingRunRepository(session).list() == []

    def test_dataset_id_is_a_plain_reference_not_a_fk(self, session_factory):
        # Models outlive their datasets: an orphaned model must still list.
        with session_factory() as session:
            ModelRepository(session).upsert(_model_row(dataset_id="deleted-ds"))
            session.commit()
        with session_factory() as session:
            assert ModelRepository(session).get("m1").dataset_id == "deleted-ds"


class TestTransactions:
    def test_rollback_discards_uncommitted_writes(self, session_factory):
        with session_factory() as session:
            DatasetRepository(session).upsert(_dataset_row())
            session.rollback()
        with session_factory() as session:
            assert DatasetRepository(session).get("ds1") is None

    def test_commit_persists_across_sessions(self, session_factory):
        with session_factory() as session:
            DatasetRepository(session).upsert(_dataset_row())
            session.commit()
        with session_factory() as session:
            assert DatasetRepository(session).get("ds1") is not None

    def test_partial_failure_leaves_no_partial_state(self, session_factory):
        with session_factory() as session:
            DatasetRepository(session).upsert(_dataset_row())
            TrainingRunRepository(session).add(TrainingRunRecord(model_id="missing", status="done"))
            with pytest.raises(IntegrityError):
                session.commit()
        with session_factory() as session:
            assert DatasetRepository(session).get("ds1") is None

    def test_multiple_sessions_see_committed_state(self, session_factory):
        writer = session_factory()
        reader = session_factory()
        with writer as session:
            DatasetRepository(session).upsert(_dataset_row())
            session.commit()
        with reader as session:
            assert DatasetRepository(session).get("ds1") is not None
        writer.close()
        reader.close()
