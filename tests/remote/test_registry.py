"""Provider registration, lookup, and capability handling."""

from __future__ import annotations

from pathlib import Path

import pytest

from src.remote.provider import (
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
from tests.remote.mock_provider import MockProvider


def _snapshot():
    return RemoteJobSnapshot(
        id="job1", provider="mock", external_id=None, status="queued", model_id=None, config={}
    )


class TestRegistration:
    def test_register_and_get(self):
        provider = MockProvider()
        register_provider(provider)
        try:
            assert get_provider("mock") is provider
        finally:
            clear_providers()

    def test_list_providers_reports_capabilities(self):
        register_provider(MockProvider())
        try:
            listed = {p["name"]: p["capabilities"] for p in list_providers()}
            assert "mock" in listed
            assert "cancel" in listed["mock"]
            assert "prepare" in listed["mock"]
        finally:
            clear_providers()

    def test_get_unknown_returns_none(self):
        assert get_provider("nope") is None

    def test_duplicate_registration_raises(self):
        register_provider(MockProvider())
        try:
            with pytest.raises(ProviderRegistrationError, match="already registered"):
                register_provider(MockProvider())
        finally:
            clear_providers()

    def test_replace_allows_reregistration(self):
        register_provider(MockProvider())
        try:
            second = MockProvider(external_id="mock-ext-2")
            register_provider(second, replace=True)
            assert get_provider("mock") is second
        finally:
            clear_providers()

    def test_nameless_provider_rejected(self):
        class Unnamed(RemoteExecutionProvider):
            name = ""

        with pytest.raises(ProviderRegistrationError, match="non-empty name"):
            register_provider(Unnamed())

    def test_clear_providers(self):
        register_provider(MockProvider())
        clear_providers()
        assert get_provider("mock") is None
        assert list_providers() == []


class TestCapabilities:
    def test_base_provider_declares_default_capabilities(self):
        provider = RemoteExecutionProvider()
        for operation in ("prepare", "submit", "get_status", "retrieve_artifacts", "validate_config"):
            assert provider.supports(operation)
        for operation in ("cancel", "get_logs", "list_hardware"):
            assert not provider.supports(operation)

    def test_unsupported_operations_raise_with_operation_name(self):
        provider = RemoteExecutionProvider()
        job = _snapshot()
        calls = {
            "list_hardware": lambda: provider.list_hardware(),
            "prepare": lambda: provider.prepare(job),
            "submit": lambda: provider.submit(job, {}),
            "get_status": lambda: provider.get_status(job),
            "get_logs": lambda: provider.get_logs(job),
            "cancel": lambda: provider.cancel(job),
            "retrieve_artifacts": lambda: provider.retrieve_artifacts(job, Path("dest")),
        }
        for operation, call in calls.items():
            with pytest.raises(ProviderUnsupportedOperation, match=operation):
                call()

    def test_supports_reflects_configured_capabilities(self):
        limited = MockProvider(capabilities=PROVIDER_OPERATIONS - {"cancel", "get_logs"})
        assert not limited.supports("cancel")
        assert not limited.supports("get_logs")
        assert limited.supports("prepare")
        assert limited.supports("retrieve_artifacts")

    def test_validate_config_base_accepts_anything(self):
        provider = RemoteExecutionProvider()
        assert provider.validate_config({"anything": True}) == {"anything": True}
