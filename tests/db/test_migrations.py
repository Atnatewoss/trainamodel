"""Tests for Alembic migrations and fresh-database initialization."""

import json
from pathlib import Path

from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import inspect, text

from src.common import config as common_config
from src.db.config import create_database_engine, get_engine, get_session_factory, run_migrations
from src.db.models import Base
from src.db.repositories import DatasetRepository, ModelRepository
from src.db.sync import sync_datasets, sync_models

EXPECTED_TABLES = {
    "alembic_version",
    "app_settings",
    "datasets",
    "models",
    "provider_configs",
    "remote_jobs",
    "training_runs",
}


class TestFreshInitialization:
    def test_fresh_sqlite_database_initializes(self, tmp_path):
        url = f"sqlite:///{tmp_path / 'fresh.db'}"
        engine = create_database_engine(url)
        run_migrations(engine)
        names = set(inspect(engine).get_table_names())
        assert EXPECTED_TABLES <= names
        engine.dispose()

    def test_database_file_is_created_under_tam_home(self, tmp_path, monkeypatch):
        from src.common import config as common_config
        from src.db.config import get_engine

        monkeypatch.setattr(common_config, "TAM_HOME", tmp_path)
        engine = get_engine()
        assert (tmp_path / "tam.db").exists()
        engine.dispose()

    def test_running_migrations_twice_is_a_noop(self, engine):
        # Second upgrade on an already-current database must not fail.
        run_migrations(engine)
        with engine.connect() as connection:
            version = connection.execute(text("select version_num from alembic_version")).scalar()
        assert version is not None


class TestSchemaDrift:
    def test_upgraded_schema_matches_declarative_metadata(self, engine):
        # If this fails, the migration file and models.py have diverged.
        with engine.connect() as connection:
            diffs = compare_metadata(MigrationContext.configure(connection), Base.metadata)
        assert diffs == []


class TestExistingJsonMetadataMigration:
    def test_existing_install_upgrades_and_imports_json(self, tmp_path):
        """An existing ~/.tam with JSON metadata migrates without data loss."""
        datasets_dir = tmp_path / "datasets"
        models_dir = tmp_path / "models"
        datasets_dir.mkdir()
        models_dir.mkdir()
        (datasets_dir / "legacy_ds").mkdir()
        (datasets_dir / "legacy_ds" / "metadata.json").write_text(
            json.dumps(
                {
                    "id": "legacy_ds",
                    "name": "Legacy",
                    "source_path": str(datasets_dir / "legacy_ds" / "data.csv"),
                    "num_rows": 7,
                }
            )
        )
        (models_dir / "legacy_model").mkdir()
        (models_dir / "legacy_model" / "metadata.json").write_text(
            json.dumps({"dataset_name": "Legacy", "task_type": "classification"})
        )

        url = f"sqlite:///{tmp_path / 'tam.db'}"
        engine = create_database_engine(url)
        run_migrations(engine)
        factory = get_session_factory(url)
        with factory() as session:
            sync_datasets(session, datasets_dir)
            sync_models(session, models_dir)
            session.commit()

        # Files are preserved, not moved or deleted.
        assert (datasets_dir / "legacy_ds" / "metadata.json").exists()
        assert (models_dir / "legacy_model" / "metadata.json").exists()

        with factory() as session:
            assert DatasetRepository(session).get("legacy_ds").num_rows == 7
            assert ModelRepository(session).get("legacy_model").dataset_name == "Legacy"
        engine.dispose()
