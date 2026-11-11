"""Tests for the database configuration layer."""

import sqlite3

import pytest
from sqlalchemy import create_engine, text

from src.db.config import (
    create_database_engine,
    dispose_engine,
    get_database_url,
    get_engine,
    get_session_factory,
)
from src.db.models import SettingRecord
from src.common import config as common_config


class TestDatabaseUrl:
    def test_defaults_to_sqlite_under_tam_home(self, tmp_path, monkeypatch):
        monkeypatch.setattr(common_config, "TAM_HOME", tmp_path)
        assert get_database_url() == f"sqlite:///{tmp_path / 'tam.db'}"

    def test_tam_database_url_overrides_default(self, tmp_path, monkeypatch):
        override = f"sqlite:///{tmp_path / 'other.db'}"
        monkeypatch.setenv("TAM_DATABASE_URL", override)
        assert get_database_url() == override


class TestSqliteEngine:
    def test_foreign_keys_and_wal_are_enabled(self, db_url):
        engine = create_database_engine(db_url)
        with engine.connect() as connection:
            fk = connection.execute(text("PRAGMA foreign_keys")).scalar()
            journal = connection.execute(text("PRAGMA journal_mode")).scalar()
            timeout = connection.execute(text("PRAGMA busy_timeout")).scalar()
        assert fk == 1
        assert journal == "wal"
        # The busy timeout is the 30 second connection timeout.
        assert timeout == 30000
        engine.dispose()

    def test_creates_parent_directory(self, tmp_path):
        url = f"sqlite:///{tmp_path / 'deep' / 'nested' / 'tam.db'}"
        engine = create_database_engine(url)
        with engine.connect() as connection:
            connection.execute(text("select 1"))
        engine.dispose()
        assert (tmp_path / "deep" / "nested" / "tam.db").exists()

    def test_in_memory_engine_shares_one_database(self):
        engine = create_database_engine("sqlite:///:memory:")
        from src.db.config import run_migrations

        run_migrations(engine)
        factory = get_session_factory("sqlite:///:memory:")
        with factory() as session:
            session.add(SettingRecord(key="shared", value={"a": 1}))
            session.commit()
        with factory() as session:
            assert session.get(SettingRecord, "shared") is not None
        engine.dispose()


class TestEngineLifecycle:
    def test_engine_is_cached_per_url(self, tmp_path, monkeypatch):
        url = f"sqlite:///{tmp_path / 'cache.db'}"
        monkeypatch.setenv("TAM_DATABASE_URL", url)
        first = get_engine()
        second = get_engine()
        assert first is second
        dispose_engine(url)

    def test_dispose_removes_cached_engine(self, tmp_path, monkeypatch):
        url = f"sqlite:///{tmp_path / 'disposed.db'}"
        monkeypatch.setenv("TAM_DATABASE_URL", url)
        engine = get_engine()
        dispose_engine(url)
        assert get_engine(url) is not engine


class TestPostgresConfiguration:
    def test_postgres_dialect_url_builds_an_engine(self):
        # Configuring a second SQLAlchemy-supported database must not require
        # a running server: engine creation only loads the dialect and driver.
        engine = create_database_engine("postgresql+psycopg://user:pass@localhost:5432/tam")
        assert engine.dialect.name == "postgresql"
        assert engine.dialect.driver == "psycopg"
        engine.dispose()

    def test_engine_url_round_trip(self):
        url = "postgresql+psycopg://user:pass@localhost:5432/tam"
        engine = create_engine(url)
        # str(url) masks passwords; render_as_string exposes the real URL.
        assert engine.url.render_as_string(hide_password=False) == url
        engine.dispose()
