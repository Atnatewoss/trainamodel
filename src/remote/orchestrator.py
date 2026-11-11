"""Provider-independent remote training orchestrator.

Drives a job through the lifecycle in src/remote/lifecycle.py:

    submit_training()   validate request, create the job row (QUEUED), and
                        hand it to a monitor thread
    monitor thread       PREPARING -> prepare() + submit() -> SUBMITTED,
                        poll get_status() -> RUNNING, collect logs, then
                        FINALIZING -> retrieve artifacts + register the model
                        -> COMPLETED
    cancel()            best-effort provider cancel, then CANCELLED
    timeout             provider cancel, then TIMED_OUT
    recover_jobs()      after a backend restart, resume jobs that were
                        submitted; fail jobs that were interrupted before
                        submission

State changes are validated lifecycle transitions applied as compare-and-swap
updates, so concurrent updates are safe. Logs and artifacts live on the
filesystem under the jobs dir; only metadata lands in the remote_jobs table.
Model registration goes through ModelService, exactly like local training.
"""

from __future__ import annotations

import dataclasses
import json
import logging
import shutil
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from src.common.config import (
    DATASETS_DIR,
    MODELS_DIR,
    REMOTE_JOBS_DIR,
    TAM_REMOTE_MAX_CONCURRENT_JOBS,
    TAM_REMOTE_MAX_SUBMISSIONS_PER_HOUR,
    TAM_REMOTE_MAX_SUBMISSIONS_PER_DAY,
    TAM_REMOTE_MAX_TIMEOUT_SECONDS,
)
from src.db.config import get_session_factory
from src.db.models import RemoteJobRecord
from src.db.repositories import (
    ConcurrentJobUpdateError,
    ProviderConfigRepository,
    RemoteJobRepository,
    RemoteJobNotFoundError,
    remote_job_to_dict,
)
from src.remote.artifacts import artifacts_dir, read_logs, write_logs
from src.remote.lifecycle import (
    InvalidJobTransitionError,
    JobStatus,
    is_terminal,
)
from src.remote.provider import (
    ProviderUnsupportedOperation,
    RemoteExecutionProvider,
    RemoteJobSnapshot,
)
from src.remote.registry import get_provider
from src.services.dataset import DatasetNotFoundError, DatasetService
from src.services.model import ModelService

logger = logging.getLogger(__name__)


class RemoteJobError(Exception):
    """Base class for remote job orchestration errors."""


class ProviderNotAvailableError(RemoteJobError):
    """Raised when the selected provider is not registered."""


class InvalidRemoteTrainingRequestError(ValueError):
    """Raised when a remote training request fails validation."""


class SubmissionRateLimitError(RemoteJobError):
    """Raised when submission rate limit is exceeded."""


class ConcurrentJobLimitError(RemoteJobError):
    """Raised when concurrent job limit is exceeded."""


class MaximumTimeoutExceededError(RemoteJobError):
    """Raised when requested timeout exceeds maximum."""


class UnsupportedHardwareError(RemoteJobError):
    """Raised when requested hardware is unsupported."""


@dataclasses.dataclass
class RemoteTrainingRequest:
    """Provider-independent training request; mirrors the local training
    parameters plus provider selection (hardware replaces device)."""

    dataset_id: str
    provider: str
    hardware: str | None = None
    timeout_seconds: float | None = None
    name: str | None = None
    task: str | None = None
    epochs: int = 10
    batch_size: int = 32
    lr: float = 0.001
    optimizer: str = "adam"
    optimizer_kwargs: dict | None = None
    val_split: float = 0.15
    test_split: float = 0.15
    target: str | None = None
    init_mode: str = "scratch"
    base_model_id: str | None = None
    freeze_backbone: bool = False


def _as_utc(timestamp: datetime) -> datetime:
    # SQLite returns naive datetimes for tz-aware columns; they are UTC.
    return timestamp.replace(tzinfo=timezone.utc) if timestamp.tzinfo is None else timestamp


class RemoteTrainingOrchestrator:
    def __init__(
        self,
        *,
        models_dir: Path | None = None,
        datasets_dir: Path | None = None,
        jobs_dir: Path | None = None,
        session_factory=None,
        poll_interval: float = 5.0,
    ):
        self._sessions = session_factory or get_session_factory()
        self._models_dir = models_dir or MODELS_DIR
        self._datasets_dir = datasets_dir or DATASETS_DIR
        self._jobs_dir = Path(jobs_dir) if jobs_dir else REMOTE_JOBS_DIR
        self._poll_interval = poll_interval
        self._models = ModelService(base_dir=self._models_dir, session_factory=self._sessions)
        self._datasets = DatasetService(base_dir=self._datasets_dir, session_factory=self._sessions)
        # job id -> cancel event for the running monitor thread
        self._monitors: dict[str, threading.Event] = {}

    # ------------------------------------------------------------------ API

    def submit_training(self, request: RemoteTrainingRequest | dict) -> dict:
        """Validate a request, create a QUEUED job, and start its monitor.

        Returns the job dict (the monitor thread advances it asynchronously).
        Raises InvalidRemoteTrainingRequestError or ProviderNotAvailableError.
        """
        if isinstance(request, dict):
            request = RemoteTrainingRequest(**request)
        dataset = self._validate_request(request)
        provider = get_provider(request.provider)
        if provider is None:
            raise ProviderNotAvailableError(f"no registered provider named '{request.provider}'")

        settings = self._load_provider_settings(request.provider)
        if request.hardware is not None:
            settings = {**settings, "hardware": request.hardware}
        provider_config = provider.validate_config(settings)

        # Timeout safeguard.
        timeout = request.timeout_seconds
        if timeout is None:
            timeout = 3600.0
        if TAM_REMOTE_MAX_TIMEOUT_SECONDS > 0 and timeout > TAM_REMOTE_MAX_TIMEOUT_SECONDS:
            raise MaximumTimeoutExceededError(
                f"requested timeout {timeout}s exceeds maximum {TAM_REMOTE_MAX_TIMEOUT_SECONDS}s"
            )

        # Hardware validation.
        if request.hardware is not None and provider.supports("list_hardware"):
            available = {h.get("name") for h in provider.list_hardware()}
            if request.hardware not in available:
                raise UnsupportedHardwareError(f"unsupported hardware '{request.hardware}'")

        # Rate/concurrency safeguards (DB-backed, cross-process).
        now = datetime.now(timezone.utc)
        with self._sessions() as session:
            repo = RemoteJobRepository(session)
            active = repo.list_active()
            if TAM_REMOTE_MAX_CONCURRENT_JOBS > 0 and len(active) >= TAM_REMOTE_MAX_CONCURRENT_JOBS:
                raise ConcurrentJobLimitError("concurrent remote job limit exceeded")
            recent_hour = [r for r in repo.list() if (_as_utc(r.created_at) >= now - timedelta(hours=1))]
            if TAM_REMOTE_MAX_SUBMISSIONS_PER_HOUR > 0 and len(recent_hour) >= TAM_REMOTE_MAX_SUBMISSIONS_PER_HOUR:
                raise SubmissionRateLimitError("hourly submission limit exceeded")
            recent_day = [r for r in repo.list() if (_as_utc(r.created_at) >= now - timedelta(days=1))]
            if TAM_REMOTE_MAX_SUBMISSIONS_PER_DAY > 0 and len(recent_day) >= TAM_REMOTE_MAX_SUBMISSIONS_PER_DAY:
                raise SubmissionRateLimitError("daily submission limit exceeded")
            session.commit()

        job_id = uuid.uuid4().hex[:12]
        config = {
            **dataclasses.asdict(request),
            "provider_config": provider_config,
            "dataset": {
                "id": dataset["id"],
                "name": dataset.get("name"),
                "source_path": dataset.get("source_path"),
                "task_type": dataset.get("task_type"),
                "data_type": dataset.get("data_type"),
                "target_column": dataset.get("target_column"),
            },
        }
        with self._sessions() as session:
            RemoteJobRepository(session).add(
                RemoteJobRecord(
                    id=job_id,
                    provider=request.provider,
                    # TAM registers remote-trained models under the dataset id,
                    # exactly like local training does.
                    model_id=dataset["id"],
                    status=JobStatus.QUEUED.value,
                    config=config,
                )
            )
            session.commit()

        self._start_monitor(job_id)
        return self.get_job(job_id)

    def get_job(self, job_id: str) -> dict:
        job = self._load(job_id)
        if job is None:
            raise RemoteJobNotFoundError(job_id)
        return remote_job_to_dict(job)

    def list_jobs(self) -> list[dict]:
        with self._sessions() as session:
            rows = RemoteJobRepository(session).list()
            session.commit()
            return [remote_job_to_dict(row) for row in rows]

    def list_hardware(self, provider_name: str) -> list[dict]:
        """Hardware options for a provider; raises if unsupported."""
        provider = get_provider(provider_name)
        if provider is None:
            raise ProviderNotAvailableError(f"no registered provider named '{provider_name}'")
        if not provider.supports("list_hardware"):
            raise ProviderUnsupportedOperation(
                f"provider '{provider_name}' does not support 'list_hardware'"
            )
        return provider.list_hardware()

    def get_job_logs(self, job_id: str) -> str | None:
        if self._load(job_id) is None:
            raise RemoteJobNotFoundError(job_id)
        return read_logs(job_id, base_dir=self._jobs_dir)

    def cancel(self, job_id: str) -> dict:
        """Cancel a job. Idempotent for already-cancelled jobs.

        Raises RemoteJobError for other finished jobs and
        ProviderUnsupportedOperation when the provider cannot cancel.
        """
        job = self._load(job_id)
        if job is None:
            raise RemoteJobNotFoundError(job_id)
        status = JobStatus(job.status)
        if status is JobStatus.CANCELLED:
            return remote_job_to_dict(job)
        if is_terminal(status):
            raise RemoteJobError(f"job {job_id} already finished as {status.value}")

        if job.external_id is not None:
            provider = get_provider(job.provider)
            if provider is None:
                raise ProviderNotAvailableError(
                    f"cannot cancel job {job_id}: provider '{job.provider}' is not registered"
                )
            if not provider.supports("cancel"):
                raise ProviderUnsupportedOperation(
                    f"provider '{job.provider}' does not support 'cancel'"
                )
            provider.cancel(RemoteJobSnapshot.from_record(job))

        try:
            self._transition(job_id, JobStatus.CANCELLED, expected=status)
        except ConcurrentJobUpdateError:
            # The monitor finished or failed the job while we were cancelling.
            job = self._load(job_id)
            if job is None or not is_terminal(JobStatus(job.status)):
                raise
            return remote_job_to_dict(job)

        event = self._monitors.get(job_id)
        if event is not None:
            event.set()
        return self.get_job(job_id)

    def finalize_job(self, job_id: str) -> dict:
        """Retrieve artifacts and register the model. Idempotent.

        Re-running on a COMPLETED job is a no-op; re-running after a crash
        between retrieval and registration converges to COMPLETED.
        """
        job = self._load(job_id)
        if job is None:
            raise RemoteJobNotFoundError(job_id)
        status = JobStatus(job.status)
        if status is JobStatus.COMPLETED:
            return remote_job_to_dict(job)
        if status is not JobStatus.FINALIZING:
            self._transition(job_id, JobStatus.FINALIZING, expected=status)
            job = self._load(job_id)

        provider = get_provider(job.provider)
        if provider is None:
            raise ProviderNotAvailableError(
                f"cannot finalize job {job_id}: provider '{job.provider}' is not registered"
            )
        snapshot = RemoteJobSnapshot.from_record(job)

        destination = artifacts_dir(job_id, base_dir=self._jobs_dir)
        retrieved = Path(provider.retrieve_artifacts(snapshot, destination))
        metadata_path = retrieved / "metadata.json"
        if not metadata_path.exists():
            raise RemoteJobError(
                f"artifacts retrieved for job {job_id} contain no metadata.json"
            )
        metadata = json.loads(metadata_path.read_text())

        model_id = job.model_id or snapshot.model_id or job_id
        model_dir = self._models_dir / model_id
        # Overwrite semantics match local retraining of the same dataset.
        shutil.copytree(retrieved, model_dir, dirs_exist_ok=True)
        self._models.create(model_id, metadata)

        result = {
            "model_id": model_id,
            "model_dir": str(model_dir),
            "artifacts_dir": str(retrieved),
        }
        self._transition(job_id, JobStatus.COMPLETED, expected=JobStatus.FINALIZING, result=result)
        self._collect_logs(provider, snapshot)
        return self.get_job(job_id)

    def recover_jobs(self) -> int:
        """Resume tracking of active jobs after a backend restart.

        Jobs that were submitted resume polling; jobs interrupted before
        submission fail (resubmitting could double-execute a workload whose
        submission was never confirmed). Returns the number of resumed jobs.
        """
        with self._sessions() as session:
            active = RemoteJobRepository(session).list_active()
            session.commit()

        resumed = 0
        for row in active:
            if row.id in self._monitors:
                continue
            if row.external_id is None:
                self._transition(
                    row.id,
                    JobStatus.FAILED,
                    error="interrupted by backend restart before submission",
                )
                continue
            if get_provider(row.provider) is None:
                self._transition(
                    row.id,
                    JobStatus.FAILED,
                    error=f"provider '{row.provider}' is not registered after restart",
                )
                continue
            self._start_monitor(row.id)
            resumed += 1
        return resumed

    # ----------------------------------------------------------- internals

    def _validate_request(self, request: RemoteTrainingRequest) -> dict:
        try:
            dataset = self._datasets.get(request.dataset_id)
        except DatasetNotFoundError as exc:
            raise InvalidRemoteTrainingRequestError(
                f"unknown dataset: {request.dataset_id}"
            ) from exc
        if get_provider(request.provider) is None:
            raise ProviderNotAvailableError(
                f"no registered provider named '{request.provider}'"
            )
        if request.epochs < 1:
            raise InvalidRemoteTrainingRequestError("epochs must be >= 1")
        if request.batch_size < 1:
            raise InvalidRemoteTrainingRequestError("batch_size must be >= 1")
        if request.lr <= 0:
            raise InvalidRemoteTrainingRequestError("lr must be > 0")
        for label in ("val_split", "test_split"):
            if not 0 <= getattr(request, label) <= 0.9:
                raise InvalidRemoteTrainingRequestError(f"{label} must be between 0 and 0.9")
        if request.init_mode not in ("scratch", "finetune"):
            raise InvalidRemoteTrainingRequestError(
                "init_mode must be 'scratch' or 'finetune'"
            )
        if request.timeout_seconds is not None and request.timeout_seconds <= 0:
            raise InvalidRemoteTrainingRequestError("timeout_seconds must be > 0")
        return dataset

    def _load_provider_settings(self, provider_name: str) -> dict:
        with self._sessions() as session:
            row = ProviderConfigRepository(session).get(provider_name)
            session.commit()
            return dict(row.settings) if row is not None and row.settings else {}

    def _start_monitor(self, job_id: str) -> None:
        event = threading.Event()
        self._monitors[job_id] = event
        thread = threading.Thread(
            target=self._run_job, args=(job_id, event), daemon=True, name=f"tam-remote-{job_id}"
        )
        thread.start()

    def _run_job(self, job_id: str, cancel_event: threading.Event) -> None:
        try:
            self._advance(job_id, cancel_event)
        except Exception as exc:
            logger.warning("remote job %s failed: %s", job_id, exc)
            self._fail(job_id, exc)
        finally:
            self._monitors.pop(job_id, None)

    def _advance(self, job_id: str, cancel_event: threading.Event) -> None:
        job = self._load(job_id)
        if job is None or is_terminal(JobStatus(job.status)):
            return
        provider = get_provider(job.provider)
        if provider is None:
            self._transition(
                job_id, JobStatus.FAILED, error=f"provider '{job.provider}' is not registered"
            )
            return
        snapshot = RemoteJobSnapshot.from_record(job)

        if JobStatus(job.status) is JobStatus.QUEUED:
            self._transition(job_id, JobStatus.PREPARING)
            workload = provider.prepare(snapshot)
            external_id = provider.submit(snapshot, workload)
            self._transition(
                job_id, JobStatus.SUBMITTED, expected=JobStatus.PREPARING, external_id=external_id
            )
            snapshot = snapshot.with_external_id(external_id)
            self._collect_logs(provider, snapshot)

        self._poll(job_id, provider, snapshot, cancel_event)

        job = self._load(job_id)
        if job is None or is_terminal(JobStatus(job.status)):
            return
        self.finalize_job(job_id)

    def _poll(
        self,
        job_id: str,
        provider: RemoteExecutionProvider,
        snapshot: RemoteJobSnapshot,
        cancel_event: threading.Event,
    ) -> None:
        timeout = (snapshot.config or {}).get("timeout_seconds") or None
        while True:
            if cancel_event.is_set():
                # cancel() performed the transition; stop without touching state.
                return
            job = self._load(job_id)
            if job is None:
                return
            current = JobStatus(job.status)
            if is_terminal(current):
                return

            reported = provider.get_status(snapshot)
            self._collect_logs(provider, snapshot)

            if reported in (JobStatus.FAILED, JobStatus.CANCELLED):
                self._transition(
                    job_id,
                    reported,
                    expected=current,
                    error=f"provider reported status '{reported.value}'",
                )
                return
            if reported is JobStatus.RUNNING and current is JobStatus.SUBMITTED:
                self._transition(job_id, JobStatus.RUNNING, expected=JobStatus.SUBMITTED)
                current = JobStatus.RUNNING
            if reported is JobStatus.COMPLETED:
                return  # _advance finalizes

            if timeout is not None:
                elapsed = datetime.now(timezone.utc) - _as_utc(job.created_at)
                if elapsed > timedelta(seconds=timeout):
                    if provider.supports("cancel"):
                        try:
                            provider.cancel(snapshot)
                        except Exception:  # pragma: no cover - best effort
                            logger.warning("timeout cancel failed for job %s", job_id)
                    self._transition(job_id, JobStatus.TIMED_OUT, expected=current)
                    return

            cancel_event.wait(self._poll_interval)

    def _collect_logs(self, provider: RemoteExecutionProvider, snapshot: RemoteJobSnapshot) -> None:
        if not provider.supports("get_logs"):
            return
        try:
            write_logs(snapshot.id, provider.get_logs(snapshot), base_dir=self._jobs_dir)
        except Exception:  # pragma: no cover - logs are best effort
            logger.warning("log collection failed for job %s", snapshot.id)

    def _fail(self, job_id: str, exc: Exception) -> None:
        try:
            self._transition(job_id, JobStatus.FAILED, error=f"{type(exc).__name__}: {exc}")
        except (
            InvalidJobTransitionError,
            ConcurrentJobUpdateError,
            RemoteJobNotFoundError,
        ):
            pass  # already terminal, moved concurrently, or deleted

    def _transition(
        self, job_id: str, target: JobStatus, *, expected: JobStatus | None = None, **fields
    ) -> RemoteJobRecord:
        with self._sessions() as session:
            row = RemoteJobRepository(session).transition(job_id, target, expected=expected, **fields)
            session.commit()
            return row

    def _load(self, job_id: str) -> RemoteJobRecord | None:
        with self._sessions() as session:
            return RemoteJobRepository(session).get(job_id)
