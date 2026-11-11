"""Settings routes: local secrets that live outside the database."""

import structlog
from fastapi import APIRouter
from pydantic import BaseModel, Field

from src.common.secrets import delete_secret, save_secret
from src.remote.providers.huggingface import TOKEN_SECRET, hf_token_status

router = APIRouter()
log = structlog.get_logger()


class HfTokenUpdate(BaseModel):
    token: str = Field(min_length=8, max_length=256, pattern=r"^hf_\S+$")


@router.get("/hf-token")
def get_hf_token() -> dict:
    # Returns whether a token is configured and from where — never the value.
    return hf_token_status()


@router.put("/hf-token")
def put_hf_token(request: HfTokenUpdate) -> dict:
    save_secret(TOKEN_SECRET, request.token)
    log.info("settings_hf_token_saved")
    return hf_token_status()


@router.delete("/hf-token")
def delete_hf_token() -> dict:
    delete_secret(TOKEN_SECRET)
    log.info("settings_hf_token_removed")
    return hf_token_status()
