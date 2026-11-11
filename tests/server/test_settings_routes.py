"""Settings routes: provider-owned credentials, value never echoed.

The route handlers are plain functions, so they are called directly; the
Pydantic model bounds the value and each provider validates its own shape.
"""

from __future__ import annotations

import stat

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from src.common import secrets
from src.remote.providers.huggingface import HuggingFaceProvider, TOKEN_SECRET
from src.remote.registry import clear_providers, register_provider
from src.trainamodel.server.routes.settings import (
    TokenUpdate,
    delete_provider_token,
    list_provider_credentials,
    put_provider_token,
)


@pytest.fixture
def hf_provider(tmp_path, monkeypatch):
    """Registered HF provider with every token source isolated."""
    monkeypatch.setattr(secrets, "SECRETS_DIR", tmp_path / "secrets")
    monkeypatch.delenv("HF_TOKEN", raising=False)
    monkeypatch.setattr("huggingface_hub.get_token", lambda: None)
    provider = HuggingFaceProvider()
    register_provider(provider)
    yield provider
    clear_providers()


class TestListProviderCredentials:
    def test_lists_unconfigured_provider(self, hf_provider):
        result = list_provider_credentials()
        (entry,) = result["providers"]
        assert entry["provider"] == "huggingface"
        assert entry["label"] == "Hugging Face token"
        assert entry["configured"] is False
        assert entry["source"] is None
        assert entry["hint"]

    def test_only_providers_with_credentials_are_listed(self, hf_provider):
        from tests.remote.mock_provider import MockProvider

        register_provider(MockProvider())
        names = [entry["provider"] for entry in list_provider_credentials()["providers"]]
        assert names == ["huggingface"]

    def test_env_token_shows_as_configured(self, hf_provider, monkeypatch):
        monkeypatch.setenv("HF_TOKEN", "hf_envtoken123456789")
        (entry,) = list_provider_credentials()["providers"]
        assert entry["configured"] is True
        assert entry["source"] == "env"


class TestProviderTokenRoundtrip:
    def test_save_then_delete(self, hf_provider):
        token = "hf_testtoken1234567890"
        status = put_provider_token("huggingface", TokenUpdate(token=token))
        assert status["configured"] is True
        assert status["source"] == "settings"

        path = secrets.SECRETS_DIR / TOKEN_SECRET
        assert path.read_text().strip() == token
        assert stat.S_IMODE(path.stat().st_mode) == 0o600

        # listings never echo the value
        assert token not in repr(list_provider_credentials())
        assert delete_provider_token("huggingface")["configured"] is False
        assert not (secrets.SECRETS_DIR / TOKEN_SECRET).exists()

    def test_invalid_token_shape_is_rejected(self, hf_provider):
        with pytest.raises(HTTPException) as exc_info:
            put_provider_token("huggingface", TokenUpdate(token="not-a-hf-token"))
        assert exc_info.value.status_code == 400
        assert "hf_" in exc_info.value.detail
        assert not (secrets.SECRETS_DIR / TOKEN_SECRET).exists()

    def test_empty_token_rejected_by_the_model(self, hf_provider):
        with pytest.raises(ValidationError):
            TokenUpdate(token="")

    def test_unknown_provider_is_404(self, hf_provider):
        with pytest.raises(HTTPException) as exc_info:
            put_provider_token("does-not-exist", TokenUpdate(token="hf_testtoken1234567890"))
        assert exc_info.value.status_code == 404

    def test_provider_without_credentials_is_404(self, hf_provider):
        from tests.remote.mock_provider import MockProvider

        register_provider(MockProvider())
        with pytest.raises(HTTPException) as exc_info:
            delete_provider_token("mock")
        assert exc_info.value.status_code == 404
