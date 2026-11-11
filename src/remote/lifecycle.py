"""Provider-independent remote job lifecycle.

Every state change goes through validate_transition() so a job can never move
backwards or out of a terminal state; RemoteJobRepository additionally enforces
transitions with a compare-and-swap update, making concurrent updates safe.

States:
    QUEUED      job row created, nothing sent to the provider yet
    PREPARING   provider.prepare() is packaging the workload
    SUBMITTED   provider.submit() returned an external id
    RUNNING     the provider reports the workload executing
    FINALIZING  artifacts are being retrieved and the model registered
    COMPLETED   model registered through ModelService (terminal)
    FAILED      provider or orchestration error (terminal)
    CANCELLED   cancelled by the user (terminal)
    TIMED_OUT   exceeded timeout_seconds (terminal)
"""

from __future__ import annotations

from enum import Enum


class JobStatus(Enum):
    QUEUED = "queued"
    PREPARING = "preparing"
    SUBMITTED = "submitted"
    RUNNING = "running"
    FINALIZING = "finalizing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"
    TIMED_OUT = "timed_out"


TERMINAL_STATUSES = frozenset(
    {
        JobStatus.COMPLETED,
        JobStatus.FAILED,
        JobStatus.CANCELLED,
        JobStatus.TIMED_OUT,
    }
)

VALID_TRANSITIONS: dict[JobStatus, frozenset[JobStatus]] = {
    JobStatus.QUEUED: frozenset({JobStatus.PREPARING, JobStatus.FAILED, JobStatus.CANCELLED}),
    JobStatus.PREPARING: frozenset({JobStatus.SUBMITTED, JobStatus.FAILED, JobStatus.CANCELLED}),
    # Providers may skip RUNNING and report completion straight after submit.
    JobStatus.SUBMITTED: frozenset(
        {
            JobStatus.RUNNING,
            JobStatus.FINALIZING,
            JobStatus.FAILED,
            JobStatus.CANCELLED,
            JobStatus.TIMED_OUT,
        }
    ),
    JobStatus.RUNNING: frozenset(
        {JobStatus.FINALIZING, JobStatus.FAILED, JobStatus.CANCELLED, JobStatus.TIMED_OUT}
    ),
    JobStatus.FINALIZING: frozenset({JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED}),
    JobStatus.COMPLETED: frozenset(),
    JobStatus.FAILED: frozenset(),
    JobStatus.CANCELLED: frozenset(),
    JobStatus.TIMED_OUT: frozenset(),
}


class InvalidJobTransitionError(ValueError):
    """Raised when a state change is not part of the lifecycle."""

    def __init__(self, current: JobStatus, target: JobStatus):
        self.current = current
        self.target = target
        super().__init__(f"invalid job transition: {current.value} -> {target.value}")


class ConcurrentJobUpdateError(Exception):
    """Raised when another thread or process changed the job state first."""


def coerce_status(status: JobStatus | str) -> JobStatus:
    return status if isinstance(status, JobStatus) else JobStatus(status)


def is_terminal(status: JobStatus | str) -> bool:
    return coerce_status(status) in TERMINAL_STATUSES


def validate_transition(current: JobStatus | str, target: JobStatus | str) -> None:
    """Raise InvalidJobTransitionError unless current -> target is valid."""
    current_status = coerce_status(current)
    target_status = coerce_status(target)
    if target_status not in VALID_TRANSITIONS[current_status]:
        raise InvalidJobTransitionError(current_status, target_status)
