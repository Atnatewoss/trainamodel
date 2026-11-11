"""Shared fixtures: an isolated migrated SQLite database per test."""

import pytest
from sqlalchemy.orm import sessionmaker

from src.db.config import create_database_engine, run_migrations


@pytest.fixture
def db_url(tmp_path) -> str:
    return f"sqlite:///{tmp_path / 'tam-test.db'}"


@pytest.fixture
def engine(db_url):
    engine = create_database_engine(db_url)
    run_migrations(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def session_factory(engine) -> sessionmaker:
    return sessionmaker(bind=engine, expire_on_commit=False)
