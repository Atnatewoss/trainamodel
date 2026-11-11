"""Remote execution: provider contract, registry, lifecycle.

Persistence uses the existing src/db layer (remote_jobs and provider_configs
tables); logs and artifacts live on the filesystem under the jobs dir. No
concrete provider is registered here — providers (e.g. Hugging Face) register
themselves from their own modules.

Import the orchestrator explicitly (from src.remote.orchestrator import
RemoteTrainingOrchestrator): it depends on the repository layer, which imports
src.remote.lifecycle and would be circular through this package init.
"""

from src.remote.lifecycle import (
    TERMINAL_STATUSES,
    ConcurrentJobUpdateError,
    InvalidJobTransitionError,
    JobStatus,
    is_terminal,
    validate_transition,
)
from src.remote.provider import (
    CORE_OPERATIONS,
    PROVIDER_OPERATIONS,
    ProviderUnsupportedOperation,
    RemoteExecutionProvider,
    RemoteJobSnapshot,
)
from src.remote.registry import (
    ProviderRegistrationError,
    clear_providers,
    get_provider,
    list_providers,
    register_provider,
)

__all__ = [
    "CORE_OPERATIONS",
    "PROVIDER_OPERATIONS",
    "TERMINAL_STATUSES",
    "ConcurrentJobUpdateError",
    "InvalidJobTransitionError",
    "JobStatus",
    "ProviderRegistrationError",
    "ProviderUnsupportedOperation",
    "RemoteExecutionProvider",
    "RemoteJobSnapshot",
    "clear_providers",
    "get_provider",
    "is_terminal",
    "list_providers",
    "register_provider",
    "validate_transition",
]
