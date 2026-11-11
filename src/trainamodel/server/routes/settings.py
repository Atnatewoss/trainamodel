"""Settings routes: provider credentials that live outside the database.

Credential handling is provider-owned: each provider describes what it needs
(`credential_status`, value never included) and validates/stores it itself
(`set_credential`), so new providers show up here without route changes.
"""

import structlog
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from src.remote.registry import get_provider, list_providers

router = APIRouter()
log = structlog.get_logger()


class TokenUpdate(BaseModel):
    token: str = Field(min_length=1, max_length=256)


def _credential_provider(name: str):
    provider = get_provider(name)
    if provider is None or provider.credential_status() is None:
        raise HTTPException(status_code=404, detail=f"no credential settings for provider '{name}'")
    return provider


@router.get("/providers")
def list_provider_credentials() -> dict:
    entries = []
    for info in list_providers():
        provider = get_provider(info["name"])
        status = provider.credential_status() if provider is not None else None
        if status:
            entries.append({"provider": info["name"], **status})
    return {"providers": entries}


@router.put("/providers/{name}/token")
def put_provider_token(name: str, request: TokenUpdate) -> dict:
    provider = _credential_provider(name)
    try:
        status = provider.set_credential(request.token)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    log.info("settings_provider_token_saved", provider=name)
    return status


@router.delete("/providers/{name}/token")
def delete_provider_token(name: str) -> dict:
    provider = _credential_provider(name)
    log.info("settings_provider_token_removed", provider=name)
    return provider.set_credential(None)
