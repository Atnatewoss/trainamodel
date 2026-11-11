"""Remote routes: HTTP translation over the orchestrator contract.

The handlers are plain functions, so they are called directly with the
module-level orchestrator swapped for an isolated test instance.
"""

from __future__ import annotations

import time

import pytest
from fastapi import HTTPException

from src.remote.lifecycle import TERMINAL_STATUSES
from src.remote.orchestrator import RemoteTrainingOrchestrator
from src.remote.registry import clear_providers, register_provider
from src.trainamodel.server.routes import remote as remote_routes
from src.trainamodel.server.routes.remote import (
    RemoteTrainRequest,
    cancel_remote_job,
    get_remote_job,
    get_remote_job_logs,
    list_provider_hardware,
    list_remote_jobs,
    list_remote_providers,
    submit_remote_job,
)
from tests.db.test_services_db import _write_dataset
from tests.remote.mock_provider import MockProvider

TERMINAL_VALUES = {status.value for status in TERMINAL_STATUSES}


@pytest.fixture
def mock():
    provider = MockProvider()
    provider.credential_status = lambda: {
        "label": "Mock token",
        "configured": False,
        "source": None,
    }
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
    base = tmp_path / "datasets"
    _write_dataset(base, "remote_ds")
    return base


@pytest.fixture
def routes(orchestrator, mock, monkeypatch):
    monkeypatch.setattr(remote_routes, "orchestrator", orchestrator)
    return orchestrator


def _wait(orchestrator, job_id, timeout=5.0):
    deadline = time.monotonic() + timeout
    job = orchestrator.get_job(job_id)
    while time.monotonic() < deadline and job["status"] not in TERMINAL_VALUES:
        time.sleep(0.005)
        job = orchestrator.get_job(job_id)
    return job


def test_lists_providers_with_limits(routes):
    result = list_remote_providers()
    (provider,) = result["providers"]
    assert provider["name"] == "mock"
    assert "submit" in provider["capabilities"]
    assert provider["credential"]["label"] == "Mock token"
    assert result["limits"]["max_timeout_seconds"] > 0


def test_lists_hardware_from_provider(routes):
    assert list_provider_hardware("mock")["hardware"] == [{"name": "mock-cpu"}, {"name": "mock-gpu"}]


def test_unknown_provider_hardware_is_404(routes):
    with pytest.raises(HTTPException) as error:
        list_provider_hardware("nope")
    assert error.value.status_code == 404


def test_submit_tracks_job_to_completion(routes, dataset_dir):
    job = submit_remote_job(
        RemoteTrainRequest(
            dataset_id="remote_ds", provider="mock", hardware="mock-gpu", timeout_seconds=60
        )
    )
    assert job["provider"] == "mock"
    assert job["config"]["hardware"] == "mock-gpu"

    final = _wait(routes, job["id"])
    assert final["status"] == "completed"
    assert get_remote_job(job["id"])["status"] == "completed"
    assert [row["id"] for row in list_remote_jobs()["jobs"]] == [job["id"]]
    assert get_remote_job_logs(job["id"])["logs"] == "mock log line\n"


def test_submit_unknown_dataset_is_422(routes):
    with pytest.raises(HTTPException) as error:
        submit_remote_job(RemoteTrainRequest(dataset_id="missing", provider="mock"))
    assert error.value.status_code == 422


def test_unsupported_hardware_is_400(routes, dataset_dir):
    with pytest.raises(HTTPException) as error:
        submit_remote_job(
            RemoteTrainRequest(dataset_id="remote_ds", provider="mock", hardware="tpu")
        )
    assert error.value.status_code == 400


def test_unregistered_provider_is_404(routes, dataset_dir):
    with pytest.raises(HTTPException) as error:
        submit_remote_job(RemoteTrainRequest(dataset_id="remote_ds", provider="nope"))
    assert error.value.status_code == 404


def test_cancel_and_missing_jobs(routes, mock, dataset_dir):
    mock.statuses = ["running"]  # never completes, so cancel has a live job
    job = submit_remote_job(RemoteTrainRequest(dataset_id="remote_ds", provider="mock"))
    assert cancel_remote_job(job["id"])["status"] == "cancelled"

    for handler in (get_remote_job, get_remote_job_logs, cancel_remote_job):
        with pytest.raises(HTTPException) as error:
            handler("nope")
        assert error.value.status_code == 404
