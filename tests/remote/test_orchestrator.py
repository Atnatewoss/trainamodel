"""Remote training orchestration driven by a mock provider."""

from __future__ import annotations

import threading

import pytest

from src.db.models import RemoteJobRecord
from src.db.repositories import ProviderConfigRepository, RemoteJobRepository, RemoteJobNotFoundError
from src.remote.lifecycle import JobStatus
from src.remote.orchestrator import (
    InvalidRemoteTrainingRequestError,
    ProviderNotAvailableError,
    RemoteJobError,
    RemoteTrainingOrchestrator,
    RemoteTrainingRequest,
)
from src.remote.provider import PROVIDER_OPERATIONS, ProviderUnsupportedOperation
from src.remote.registry import clear_providers, register_provider
from tests.remote.mock_provider import MockProvider


def _request(**overrides):
    defaults = dict(dataset_id="remote_ds", provider="mock")
    defaults.update(overrides)
    return RemoteTrainingRequest(**defaults)


class TestHappyPath:
    def test_submit_runs_to_completion(self, orchestrator, dataset_dir, mock, wait):
        job = orchestrator.submit_training(_request())
        assert job["provider"] == "mock"
        assert job["model_id"] == "remote_ds"
        assert job["config"]["dataset"]["id"] == "remote_ds"

        final = wait(orchestrator, job["id"])
        assert final["status"] == "completed"
        assert final["error"] is None
        assert final["result"]["model_id"] == "remote_ds"

        # the provider drove the full lifecycle with TAM's job id
        assert mock.prepared == [job["id"]]
        assert mock.submitted[0][0] == job["id"]
        assert mock.retrieved[0][0] == job["id"]
        assert mock.validated_configs == [{}]

        # model registered through ModelService, under the same dir layout
        # local training uses
        model = orchestrator._models.get("remote_ds")
        assert model["model_class"] == "MockModel"
        assert (orchestrator._models_dir / "remote_ds" / "model.pt").exists()
        assert (orchestrator._models_dir / "remote_ds" / "metadata.json").exists()

        # logs and artifacts live on the filesystem, not in the database
        assert orchestrator.get_job_logs(job["id"]) == "mock log line\n"
        assert (orchestrator._jobs_dir / job["id"] / "artifacts").is_dir()

    def test_submit_accepts_plain_dict(self, orchestrator, dataset_dir, mock, wait):
        job = orchestrator.submit_training({"dataset_id": "remote_ds", "provider": "mock"})
        assert wait(orchestrator, job["id"])["status"] == "completed"

    def test_list_jobs(self, orchestrator, dataset_dir, mock, wait):
        job = orchestrator.submit_training(_request())
        wait(orchestrator, job["id"])
        assert {j["id"]: j["status"] for j in orchestrator.list_jobs()}[job["id"]] == "completed"

    def test_provider_settings_feed_validate_config(
        self, orchestrator, dataset_dir, mock, session_factory, wait
    ):
        with session_factory() as session:
            ProviderConfigRepository(session).upsert("mock", settings={"hardware": "mock-gpu"})
            session.commit()
        job = orchestrator.submit_training(_request(hardware="mock-cpu"))
        wait(orchestrator, job["id"])
        assert mock.validated_configs == [{"hardware": "mock-cpu"}]


class TestFailures:
    def test_prepare_failure_fails_the_job(self, orchestrator, dataset_dir, mock, wait):
        mock.fail_at = "prepare"
        job = orchestrator.submit_training(_request())
        final = wait(orchestrator, job["id"])
        assert final["status"] == "failed"
        assert "prepare" in final["error"]
        assert mock.submitted == []
        assert not (orchestrator._models_dir / "remote_ds").exists()

    def test_submit_failure_fails_the_job(self, orchestrator, dataset_dir, mock, wait):
        mock.fail_at = "submit"
        job = orchestrator.submit_training(_request())
        final = wait(orchestrator, job["id"])
        assert final["status"] == "failed"
        assert "submit" in final["error"]
        assert final["external_id"] is None

    def test_status_query_failure_fails_the_job(self, orchestrator, dataset_dir, mock, wait):
        mock.fail_at = "get_status"
        job = orchestrator.submit_training(_request())
        final = wait(orchestrator, job["id"])
        assert final["status"] == "failed"
        assert "get_status" in final["error"]

    def test_artifact_retrieval_failure_fails_the_job(self, orchestrator, dataset_dir, mock, wait):
        mock.fail_at = "retrieve_artifacts"
        job = orchestrator.submit_training(_request())
        final = wait(orchestrator, job["id"])
        assert final["status"] == "failed"
        assert "retrieve_artifacts" in final["error"]

    def test_artifacts_without_metadata_fail_the_job(self, orchestrator, dataset_dir, mock, wait):
        mock.omit_metadata = True
        job = orchestrator.submit_training(_request())
        final = wait(orchestrator, job["id"])
        assert final["status"] == "failed"
        assert "metadata.json" in final["error"]

    def test_provider_reported_failure(self, orchestrator, dataset_dir, mock, wait):
        mock.statuses = ["failed"]
        job = orchestrator.submit_training(_request())
        final = wait(orchestrator, job["id"])
        assert final["status"] == "failed"
        assert "provider reported status 'failed'" in final["error"]


class TestCancellation:
    def test_cancel_running_job(self, orchestrator, dataset_dir, mock, wait):
        mock.statuses = ["running"]
        job = orchestrator.submit_training(_request())
        wait(orchestrator, job["id"], until="running")
        cancelled = orchestrator.cancel(job["id"])
        assert cancelled["status"] == "cancelled"
        assert mock.cancelled == [job["id"]]
        final = wait(orchestrator, job["id"])
        assert final["status"] == "cancelled"
        assert not (orchestrator._models_dir / "remote_ds").exists()

    def test_cancel_during_prepare(self, orchestrator, dataset_dir, mock, wait):
        gate = threading.Event()
        mock.prepare_gate = gate
        job = orchestrator.submit_training(_request())
        wait(orchestrator, job["id"], until="preparing")
        cancelled = orchestrator.cancel(job["id"])
        assert cancelled["status"] == "cancelled"
        assert mock.cancelled == []  # never submitted: no provider-side cancel
        gate.set()
        final = wait(orchestrator, job["id"])
        assert final["status"] == "cancelled"
        assert not (orchestrator._models_dir / "remote_ds").exists()

    def test_cancel_when_provider_cannot_cancel(
        self, orchestrator, dataset_dir, session_factory, wait
    ):
        provider = MockProvider(statuses=["running"], capabilities=PROVIDER_OPERATIONS - {"cancel"})
        register_provider(provider)
        try:
            job = orchestrator.submit_training(_request())
            wait(orchestrator, job["id"], until="running")
            with pytest.raises(ProviderUnsupportedOperation, match="cancel"):
                orchestrator.cancel(job["id"])
            # end the job so the monitor thread stops before the test exits
            with session_factory() as session:
                RemoteJobRepository(session).transition(job["id"], JobStatus.FAILED)
                session.commit()
            assert wait(orchestrator, job["id"])["status"] == "failed"
        finally:
            clear_providers()

    def test_cancel_completed_job_raises(self, orchestrator, dataset_dir, mock, wait):
        job = orchestrator.submit_training(_request())
        wait(orchestrator, job["id"])
        with pytest.raises(RemoteJobError, match="already finished"):
            orchestrator.cancel(job["id"])

    def test_cancel_is_idempotent(self, orchestrator, dataset_dir, mock, wait):
        mock.statuses = ["running"]
        job = orchestrator.submit_training(_request())
        wait(orchestrator, job["id"], until="running")
        first = orchestrator.cancel(job["id"])
        second = orchestrator.cancel(job["id"])
        assert first["status"] == second["status"] == "cancelled"


class TestTimeout:
    def test_job_times_out_and_cancels(self, orchestrator, dataset_dir, mock, wait):
        mock.statuses = ["running"]
        job = orchestrator.submit_training(_request(timeout_seconds=0.1))
        final = wait(orchestrator, job["id"])
        assert final["status"] == "timed_out"
        assert mock.cancelled == [job["id"]]
        assert not (orchestrator._models_dir / "remote_ds").exists()


class TestRecovery:
    def _insert_job(self, session_factory, **fields):
        defaults = dict(
            id="recover1",
            provider="mock",
            external_id="mock-ext-1",
            model_id="remote_ds",
            status="running",
            config={"dataset_id": "remote_ds"},
        )
        defaults.update(fields)
        with session_factory() as session:
            RemoteJobRepository(session).add(RemoteJobRecord(**defaults))
            session.commit()

    def test_resumes_submitted_job(self, orchestrator, dataset_dir, mock, session_factory, wait):
        mock.statuses = ["completed"]
        self._insert_job(session_factory)
        assert orchestrator.recover_jobs() == 1
        final = wait(orchestrator, "recover1")
        assert final["status"] == "completed"
        assert mock.retrieved[0][0] == "recover1"
        assert (orchestrator._models_dir / "remote_ds").exists()

    def test_recovery_resumes_finalizing_job(
        self, orchestrator, dataset_dir, mock, session_factory, wait
    ):
        # simulates a crash between artifact retrieval and model registration
        self._insert_job(session_factory, id="fin", status="finalizing")
        mock.statuses = ["completed"]
        assert orchestrator.recover_jobs() == 1
        assert wait(orchestrator, "fin")["status"] == "completed"

    def test_interrupted_before_submission_fails(self, orchestrator, dataset_dir, session_factory):
        self._insert_job(session_factory, id="stuck", status="preparing", external_id=None)
        assert orchestrator.recover_jobs() == 0
        job = orchestrator.get_job("stuck")
        assert job["status"] == "failed"
        assert "interrupted by backend restart" in job["error"]

    def test_unknown_provider_fails_after_restart(self, orchestrator, session_factory):
        self._insert_job(session_factory, id="ghosted", provider="ghost")
        assert orchestrator.recover_jobs() == 0
        job = orchestrator.get_job("ghosted")
        assert job["status"] == "failed"
        assert "not registered" in job["error"]


class TestIdempotentFinalization:
    def test_finalize_completed_job_is_a_noop(self, orchestrator, dataset_dir, mock, wait):
        job = orchestrator.submit_training(_request())
        wait(orchestrator, job["id"])
        metadata_path = orchestrator._models_dir / "remote_ds" / "metadata.json"
        before = metadata_path.read_text()
        again = orchestrator.finalize_job(job["id"])
        assert again["status"] == "completed"
        assert metadata_path.read_text() == before
        assert len(mock.retrieved) == 1  # no second artifact retrieval

    def test_finalize_resumes_crashed_finalization(self, orchestrator, dataset_dir, mock, session_factory):
        with session_factory() as session:
            RemoteJobRepository(session).add(
                RemoteJobRecord(
                    id="crashfin",
                    provider="mock",
                    external_id="mock-ext-1",
                    model_id="remote_ds",
                    status="finalizing",
                    config={"dataset_id": "remote_ds"},
                )
            )
            session.commit()
        final = orchestrator.finalize_job("crashfin")
        assert final["status"] == "completed"
        assert final["result"]["model_id"] == "remote_ds"


class TestRequestValidation:
    def test_unknown_dataset(self, orchestrator, mock):
        with pytest.raises(InvalidRemoteTrainingRequestError, match="unknown dataset"):
            orchestrator.submit_training(_request(dataset_id="nope"))

    def test_unknown_provider(self, orchestrator, dataset_dir):
        with pytest.raises(ProviderNotAvailableError, match="no registered provider"):
            orchestrator.submit_training(_request(provider="ghost"))

    @pytest.mark.parametrize(
        "field,value",
        [
            ("epochs", 0),
            ("batch_size", 0),
            ("lr", 0),
            ("val_split", 1.5),
            ("test_split", -1),
            ("init_mode", "bogus"),
            ("timeout_seconds", -1),
        ],
    )
    def test_invalid_parameters(self, orchestrator, dataset_dir, mock, field, value):
        with pytest.raises(InvalidRemoteTrainingRequestError):
            orchestrator.submit_training(_request(**{field: value}))

    def test_get_missing_job_raises(self, orchestrator):
        with pytest.raises(RemoteJobNotFoundError):
            orchestrator.get_job("ghost")

    def test_logs_of_missing_job_raises(self, orchestrator):
        with pytest.raises(RemoteJobNotFoundError):
            orchestrator.get_job_logs("ghost")

    def test_list_hardware(self, orchestrator, mock):
        assert {h["name"] for h in orchestrator.list_hardware("mock")} == {"mock-cpu", "mock-gpu"}

    def test_list_hardware_unknown_provider(self, orchestrator):
        with pytest.raises(ProviderNotAvailableError):
            orchestrator.list_hardware("ghost")

    def test_list_hardware_unsupported(self, orchestrator, mock):
        mock.capabilities = frozenset(PROVIDER_OPERATIONS - {"list_hardware"})
        with pytest.raises(ProviderUnsupportedOperation, match="list_hardware"):
            orchestrator.list_hardware("mock")
