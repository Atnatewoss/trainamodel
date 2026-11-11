"""Shared fixtures for remote execution tests."""

from __future__ import annotations

import time

import pytest

from src.remote.lifecycle import TERMINAL_STATUSES
from src.remote.orchestrator import RemoteTrainingOrchestrator
from src.remote.registry import clear_providers, register_provider
from tests.db.test_services_db import _write_dataset
from tests.remote.mock_provider import MockProvider

TERMINAL_VALUES = {status.value for status in TERMINAL_STATUSES}


@pytest.fixture
def mock():
    provider = MockProvider()
    register_provider(provider)
    yield provider
    clear_providers()


@pytest.fixture
def orchestrator(tmp_path, session_factory):
    return RemoteTrainingOrchestrator(
        models_dir=tmp_path / "models",
        datasets_dir=tmp_path / "datasets",
        jobs_dir=tmp_path / "remote_jobs",
        session_factory=session_factory,
        poll_interval=0.01,
    )


@pytest.fixture
def dataset_dir(tmp_path):
    """A dataset on disk that DatasetService can reconcile into the DB."""
    base = tmp_path / "datasets"
    _write_dataset(base, "remote_ds")
    return base


@pytest.fixture
def wait():
    """Poll a job until it reaches `until` (or any terminal state)."""

    def _wait(orchestrator, job_id, until=None, timeout=5.0):
        deadline = time.monotonic() + timeout
        job = None
        while time.monotonic() < deadline:
            job = orchestrator.get_job(job_id)
            if until is None:
                if job["status"] in TERMINAL_VALUES:
                    break
            elif job["status"] == until:
                break
            time.sleep(0.005)
        return job if job is not None else orchestrator.get_job(job_id)

    return _wait
