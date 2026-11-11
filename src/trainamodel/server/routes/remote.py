"""Remote training routes.

The orchestrator owns request validation, safeguards, and the job lifecycle;
these routes only translate HTTP into its API and its exceptions into status
codes, so Studio never needs to know which provider is registered.
"""

import structlog
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from src.common.config import (
    TAM_REMOTE_MAX_CONCURRENT_JOBS,
    TAM_REMOTE_MAX_SUBMISSIONS_PER_DAY,
    TAM_REMOTE_MAX_SUBMISSIONS_PER_HOUR,
    TAM_REMOTE_MAX_TIMEOUT_SECONDS,
)
from src.db.repositories import RemoteJobNotFoundError
from src.remote.orchestrator import (
    ConcurrentJobLimitError,
    InvalidRemoteTrainingRequestError,
    MaximumTimeoutExceededError,
    ProviderNotAvailableError,
    RemoteJobError,
    RemoteTrainingOrchestrator,
    SubmissionRateLimitError,
    UnsupportedHardwareError,
)
from src.remote.provider import ProviderUnsupportedOperation
from src.remote.registry import get_provider, list_providers

router = APIRouter()
log = structlog.get_logger()

orchestrator = RemoteTrainingOrchestrator()

#: Orchestrator and provider errors, most specific first, with their HTTP status.
_ERROR_STATUS = (
    (InvalidRemoteTrainingRequestError, 422),
    (ProviderNotAvailableError, 404),
    (RemoteJobNotFoundError, 404),
    (SubmissionRateLimitError, 429),
    (ConcurrentJobLimitError, 429),
    (MaximumTimeoutExceededError, 400),
    (UnsupportedHardwareError, 400),
    (ProviderUnsupportedOperation, 501),
    (RemoteJobError, 409),
)
REMOTE_ERRORS = tuple(error_type for error_type, _ in _ERROR_STATUS)


def _raise_http(exc: Exception):
    for error_type, status in _ERROR_STATUS:
        if isinstance(exc, error_type):
            raise HTTPException(status_code=status, detail=str(exc)) from exc
    raise exc


class RemoteTrainRequest(BaseModel):
    dataset_id: str
    provider: str
    hardware: str | None = None
    timeout_seconds: float | None = Field(default=None, gt=0)
    name: str | None = None
    task: str | None = None
    epochs: int = Field(default=10, ge=1, le=10000)
    batch_size: int = Field(default=32, ge=1, le=8192)
    lr: float = Field(default=0.001, gt=0, le=10)
    optimizer: str = "adam"
    optimizer_kwargs: dict | None = None
    val_split: float = Field(default=0.15, ge=0, le=0.9)
    test_split: float = Field(default=0.15, ge=0, le=0.9)
    target: str | None = None
    init_mode: str = Field(default="scratch", pattern="^(scratch|finetune)$")
    base_model_id: str | None = None
    freeze_backbone: bool = False


@router.get("/providers")
def list_remote_providers() -> dict:
    """Registered providers with capabilities, credential status, and limits."""
    providers = []
    for info in list_providers():
        provider = get_provider(info["name"])
        providers.append(
            {
                **info,
                "credential": provider.credential_status() if provider is not None else None,
            }
        )
    return {
        "providers": providers,
        "limits": {
            "max_timeout_seconds": TAM_REMOTE_MAX_TIMEOUT_SECONDS,
            "max_concurrent_jobs": TAM_REMOTE_MAX_CONCURRENT_JOBS,
            "max_submissions_per_hour": TAM_REMOTE_MAX_SUBMISSIONS_PER_HOUR,
            "max_submissions_per_day": TAM_REMOTE_MAX_SUBMISSIONS_PER_DAY,
        },
    }


@router.get("/providers/{name}/hardware")
def list_provider_hardware(name: str) -> dict:
    """Hardware options the provider offers, straight from the provider SDK."""
    try:
        return {"hardware": orchestrator.list_hardware(name)}
    except (ProviderNotAvailableError, ProviderUnsupportedOperation) as exc:
        _raise_http(exc)
    except Exception as exc:  # provider SDK failure: missing token, network, plan
        log.warning("remote_hardware_failed", provider=name, error=str(exc))
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/jobs")
def submit_remote_job(request: RemoteTrainRequest) -> dict:
    try:
        job = orchestrator.submit_training(request.model_dump())
    except REMOTE_ERRORS as exc:
        _raise_http(exc)
    log.info("remote_job_submitted", job_id=job["id"], provider=job["provider"])
    return job


@router.get("/jobs")
def list_remote_jobs() -> dict:
    return {"jobs": orchestrator.list_jobs()}


@router.get("/jobs/{job_id}")
def get_remote_job(job_id: str) -> dict:
    try:
        return orchestrator.get_job(job_id)
    except RemoteJobNotFoundError as exc:
        _raise_http(exc)


@router.get("/jobs/{job_id}/logs")
def get_remote_job_logs(job_id: str) -> dict:
    try:
        return {"logs": orchestrator.get_job_logs(job_id) or ""}
    except RemoteJobNotFoundError as exc:
        _raise_http(exc)


@router.post("/jobs/{job_id}/cancel")
def cancel_remote_job(job_id: str) -> dict:
    try:
        job = orchestrator.cancel(job_id)
    except REMOTE_ERRORS as exc:
        _raise_http(exc)
    log.info("remote_job_cancelled", job_id=job_id)
    return job
