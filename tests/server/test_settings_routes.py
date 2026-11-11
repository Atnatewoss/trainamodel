"""Settings routes: the HF token persists locally and is never echoed.

The route handlers are plain functions, so they are called directly; the
Pydantic model is the trust boundary for token shape.
"""

from __future__ import annotations

import stat

import pytest
from pydantic import ValidationError

from src.common import secrets
from src.remote.providers.huggingface import TOKEN_SECRET, hf_token_status, resolve_hf_token
from src.trainamodel.server.routes.settings import HfTokenUpdate, delete_hf_token, get_hf_token, put_hf_token


@pytest.fixture
def clean_token_sources(tmp_path, monkeypatch):
    """Isolate every token source: empty secrets dir, no env, no hf CLI token."""
    monkeypatch.setattr(secrets, "SECRETS_DIR", tmp_path / "secrets")
    monkeypatch.delenv("HF_TOKEN", raising=False)
    monkeypatch.setattr("huggingface_hub.get_token", lambda: None)
    return tmp_path / "secrets"


class TestHfTokenRoutes:
    def test_put_then_get_reports_configured(self, clean_token_sources):
        result = put_hf_token(HfTokenUpdate(token="hf_testtoken1234567890"))
        assert result == {"configured": True, "source": "settings"}
        assert get_hf_token() == {"configured": True, "source": "settings"}

    def test_token_stored_owner_only_and_never_echoed(self, clean_token_sources):
        token = "hf_testtoken1234567890"
        put_hf_token(HfTokenUpdate(token=token))
        path = clean_token_sources / TOKEN_SECRET
        assert path.read_text().strip() == token
        assert stat.S_IMODE(path.stat().st_mode) == 0o600
        assert stat.S_IMODE(clean_token_sources.stat().st_mode) == 0o700
        # responses carry status only, never the value
        assert token not in repr(get_hf_token())

    def test_delete_removes_token(self, clean_token_sources):
        put_hf_token(HfTokenUpdate(token="hf_testtoken1234567890"))
        assert delete_hf_token() == {"configured": False, "source": None}
        assert get_hf_token() == {"configured": False, "source": None}

    def test_env_token_wins_over_saved_file(self, clean_token_sources, monkeypatch):
        put_hf_token(HfTokenUpdate(token="hf_testtoken1234567890"))
        monkeypatch.setenv("HF_TOKEN", "hf_envtoken123456789")
        assert get_hf_token() == {"configured": True, "source": "env"}

    def test_malformed_tokens_rejected(self):
        for bad in ("", "short", "not-a-hf-token", "hf_ with spaces"):
            with pytest.raises(ValidationError):
                HfTokenUpdate(token=bad)


class TestTokenResolution:
    def test_resolution_order_env_file_cli(self, clean_token_sources, monkeypatch):
        assert resolve_hf_token() is None
        assert hf_token_status() == {"configured": False, "source": None}

        monkeypatch.setattr("huggingface_hub.get_token", lambda: "hf_clitoken1234567890")
        assert resolve_hf_token() == "hf_clitoken1234567890"  # hf CLI fallback
        assert hf_token_status()["source"] == "huggingface-cli"

        put_hf_token(HfTokenUpdate(token="hf_testtoken1234567890"))
        assert resolve_hf_token() == "hf_testtoken1234567890"  # settings file beats CLI
        assert hf_token_status()["source"] == "settings"

        monkeypatch.setenv("HF_TOKEN", "hf_envtoken123456789")
        assert resolve_hf_token() == "hf_envtoken123456789"  # env beats everything
        assert hf_token_status()["source"] == "env"

    def test_env_var_without_secrets(self, clean_token_sources, monkeypatch):
        monkeypatch.setenv("HF_TOKEN", " hf_envtoken123456789 \n")
        assert resolve_hf_token() == "hf_envtoken123456789"  # trimmed
