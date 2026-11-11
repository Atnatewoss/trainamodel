"""Database layer for tam: engine, session, model, repository, and sync.

Boundaries:
  - config.py       engine/session lifecycle, URL resolution, migrations
  - models.py        SQLAlchemy declarative records
  - repositories.py data-access boundary used by application services
  - sync.py          idempotent JSON metadata -> database reconciliation

Large artifacts (dataset files, model weights, plots) stay on the filesystem;
this layer stores structured metadata and references only.
"""

from src.db.config import (
    create_database_engine,
    dispose_engine,
    get_database_url,
    get_engine,
    get_session_factory,
    run_migrations,
)

__all__ = [
    "create_database_engine",
    "dispose_engine",
    "get_database_url",
    "get_engine",
    "get_session_factory",
    "run_migrations",
]
