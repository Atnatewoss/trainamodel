"""Database configuration: URL resolution, engine and session lifecycle.

Resolution order for the database URL:
  1. TAM_DATABASE_URL environment variable (any SQLAlchemy URL, e.g.
     postgresql+psycopg://user:pass@host/db)
  2. sqlite:///{TAM_HOME}/tam.db (default)

SQLite specifics applied on every connection:
  - PRAGMA foreign_keys=ON   (enforce FK constraints)
  - PRAGMA journal_mode=WAL  (readers do not block the writer)
  - PRAGMA synchronous=NORMAL (WAL-appropriate durability)
  - 30 second busy timeout for concurrent access

Sessions are never shared between threads; each caller gets its own session
from the factory. Engines are cached per URL and disposed on shutdown.
"""

from __future__ import annotations

import os
import threading
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from src.common import config as common_config

BUSY_TIMEOUT_SECONDS = 30
_MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"

_engines: dict[str, Engine] = {}
_migrated_urls: set[str] = set()
_state_lock = threading.Lock()


def get_database_url() -> str:
    """Return the database URL from TAM_DATABASE_URL or the SQLite default."""
    override = os.environ.get("TAM_DATABASE_URL")
    if override:
        return override
    # Read through the module so tests can redirect TAM_HOME.
    return f"sqlite:///{common_config.TAM_HOME / 'tam.db'}"


def create_database_engine(url: str) -> Engine:
    """Create an engine for any SQLAlchemy URL, applying SQLite defaults."""
    if url.startswith("sqlite"):
        path = url.removeprefix("sqlite:///")
        in_memory = path in ("", ":memory:")
        connect_args = {"timeout": BUSY_TIMEOUT_SECONDS, "check_same_thread": False}
        kwargs = {}
        if in_memory:
            # One shared connection so all sessions see the same in-memory DB.
            kwargs["poolclass"] = StaticPool
        else:
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        engine = create_engine(url, connect_args=connect_args, **kwargs)
        _install_sqlite_pragmas(engine, wal=not in_memory)
        return engine
    return create_engine(url, pool_pre_ping=True)


def _install_sqlite_pragmas(engine: Engine, *, wal: bool) -> None:
    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        if wal:
            cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA synchronous=NORMAL")
        cursor.close()


def get_engine(url: str | None = None) -> Engine:
    """Return the cached engine for a URL, running migrations on first use."""
    resolved = url or get_database_url()
    with _state_lock:
        engine = _engines.get(resolved)
        if engine is None:
            engine = create_database_engine(resolved)
            _engines[resolved] = engine
        if resolved not in _migrated_urls:
            _alembic_upgrade(engine)
            _migrated_urls.add(resolved)
        return engine


def get_session_factory(url: str | None = None) -> sessionmaker[Session]:
    """Return a session factory bound to the engine for the URL."""
    engine = get_engine(url)
    # Default autoflush keeps pending writes from the JSON sync visible to
    # queries in the same transaction; expire_on_commit=False lets detached
    # rows be read after the session closes.
    return sessionmaker(bind=engine, expire_on_commit=False)


def run_migrations(engine: Engine | None = None, *, url: str | None = None) -> None:
    """Run Alembic migrations to head for an engine or URL.

    Safe to call repeatedly: Alembic tracks applied revisions.
    """
    target = engine if engine is not None else get_engine(url)
    _alembic_upgrade(target)


def dispose_engine(url: str | None = None) -> None:
    """Dispose cached engines. With no URL, disposes every engine."""
    with _state_lock:
        targets = list(_engines.values()) if url is None else [_engines[url]] if url in _engines else []
        keys = [url] if url is not None else list(_engines.keys())
        for key in keys:
            _engines.pop(key, None)
            _migrated_urls.discard(key)
    for target in targets:
        target.dispose()


def _alembic_upgrade(engine: Engine) -> None:
    cfg = Config()
    cfg.set_main_option("script_location", str(_MIGRATIONS_DIR))
    # Escape for configparser interpolation; the engine is passed directly below.
    cfg.set_main_option("sqlalchemy.url", str(engine.url).replace("%", "%%"))
    cfg.attributes["engine"] = engine
    command.upgrade(cfg, "head")
