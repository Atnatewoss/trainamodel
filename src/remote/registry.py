"""Provider registry: resolves provider names to instances.

Providers are stateless singletons registered at import time (a real provider
like Hugging Face registers itself when its module is imported). The registry
is the only place provider names are resolved, so the orchestrator never
depends on a concrete provider.
"""

from __future__ import annotations

from src.remote.provider import RemoteExecutionProvider

_registry: dict[str, RemoteExecutionProvider] = {}


class ProviderRegistrationError(ValueError):
    """Raised when a provider cannot be registered under its name."""


def register_provider(
    provider: RemoteExecutionProvider, *, replace: bool = False
) -> RemoteExecutionProvider:
    """Register a provider instance under its name."""
    if not provider.name:
        raise ProviderRegistrationError("provider must set a non-empty name")
    if provider.name in _registry and not replace:
        raise ProviderRegistrationError(f"provider '{provider.name}' is already registered")
    _registry[provider.name] = provider
    return provider


def get_provider(name: str) -> RemoteExecutionProvider | None:
    """Return the registered provider for a name, or None."""
    return _registry.get(name)


def list_providers() -> list[dict]:
    """Return registered providers with their capability sets."""
    return [
        {"name": provider.name, "capabilities": sorted(provider.capabilities)}
        for provider in _registry.values()
    ]


def clear_providers() -> None:
    """Remove all registered providers (used by tests)."""
    _registry.clear()
