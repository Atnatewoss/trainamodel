"""Execution provider contract.

A provider adapts one remote compute backend to TAM's provider-independent
job lifecycle (Hugging Face Jobs, a cloud GPU provider, a local scheduler).
Providers are registered by name in src/remote/registry.py and resolved by
the orchestrator. Providers must never reach into the database; they receive
a RemoteJobSnapshot and return plain values.

Capabilities: providers declare the operations they support in `capabilities`.
Operations outside that set raise ProviderUnsupportedOperation from the base
class, and callers check provider.supports() before using optional operations
(cancel, get_logs, list_hardware). Core operations (prepare, submit,
get_status, retrieve_artifacts) are required to run a job; a provider that
lacks one fails the job with a clear error instead of being silently skipped.

Credentials: providers resolve secrets from environment variables at call
time. Persisted provider settings (provider_configs table) must never contain
credentials; ProviderConfigRepository enforces that.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from pathlib import Path

from src.db.models import RemoteJobRecord
from src.remote.lifecycle import JobStatus

#: Every operation a provider can declare support for.
PROVIDER_OPERATIONS = frozenset(
    {
        "validate_config",
        "list_hardware",
        "prepare",
        "submit",
        "get_status",
        "get_logs",
        "cancel",
        "retrieve_artifacts",
    }
)

#: Operations needed to run a job end to end.
CORE_OPERATIONS = frozenset({"prepare", "submit", "get_status", "retrieve_artifacts"})


class ProviderUnsupportedOperation(Exception):
    """Raised when a provider does not implement an operation."""


@dataclass(frozen=True)
class RemoteJobSnapshot:
    """Provider-independent view of a remote job handed to providers.

    TAM's internal job id and the provider's external id are kept separate;
    providers must use external_id (their own identifier) for follow-up calls.
    """

    id: str
    provider: str
    external_id: str | None
    status: str
    model_id: str | None
    config: dict

    @classmethod
    def from_record(cls, row: RemoteJobRecord) -> "RemoteJobSnapshot":
        return cls(
            id=row.id,
            provider=row.provider,
            external_id=row.external_id,
            status=row.status,
            model_id=row.model_id,
            config=row.config or {},
        )

    def with_external_id(self, external_id: str) -> "RemoteJobSnapshot":
        return replace(self, external_id=external_id, status=JobStatus.SUBMITTED.value)


class RemoteExecutionProvider:
    """Base class for remote execution providers.

    Subclasses set `name` and `capabilities`, then override the operations
    they support. The base implementation of every operation raises
    ProviderUnsupportedOperation.
    """

    name: str = ""
    capabilities: frozenset[str] = frozenset(
        {"validate_config", "prepare", "submit", "get_status", "retrieve_artifacts"}
    )

    def supports(self, operation: str) -> bool:
        """Return whether this provider implements an operation."""
        return operation in self.capabilities

    def credential_status(self) -> dict | None:
        """Describe the credential this provider needs for the Settings UI.

        Returns None when the provider needs no stored credential; otherwise
        a dict with at least `label`, `configured` and `source` (never the
        credential value itself).
        """
        return None

    def set_credential(self, value: str | None) -> dict:
        """Validate and store the provider credential; None clears it.

        Raises ValueError with an actionable message on a bad value; returns
        the new credential_status().
        """
        self._unsupported("set_credential")

    def _unsupported(self, operation: str):
        raise ProviderUnsupportedOperation(
            f"provider '{self.name or type(self).__name__}' does not support '{operation}'"
        )

    def validate_config(self, config: dict) -> dict:
        """Validate and normalize provider settings; raise on bad config.

        Receives persisted provider settings merged with request-level
        options (e.g. hardware). The base implementation accepts anything.
        """
        return config

    def list_hardware(self) -> list[dict]:
        """Return hardware options as dicts with at least a "name" key."""
        self._unsupported("list_hardware")

    def prepare(self, job: RemoteJobSnapshot) -> dict:
        """Package the workload for submission; returns a workload descriptor."""
        self._unsupported("prepare")

    def submit(self, job: RemoteJobSnapshot, workload: dict) -> str:
        """Submit the workload; returns the provider's external job id."""
        self._unsupported("submit")

    def get_status(self, job: RemoteJobSnapshot) -> JobStatus:
        """Map the provider-side status onto the TAM job lifecycle."""
        self._unsupported("get_status")

    def get_logs(self, job: RemoteJobSnapshot) -> str:
        """Return the current full logs for the external job."""
        self._unsupported("get_logs")

    def cancel(self, job: RemoteJobSnapshot) -> None:
        """Cancel the external job."""
        self._unsupported("cancel")

    def retrieve_artifacts(self, job: RemoteJobSnapshot, destination: Path) -> Path:
        """Download artifacts into destination; returns the directory holding
        the model artifact (must contain a metadata.json)."""
        self._unsupported("retrieve_artifacts")
