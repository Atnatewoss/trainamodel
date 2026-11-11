"""Local secret storage for TAM.

Secrets live as one owner-only file per key under ``TAM_HOME/secrets`` —
never in the database, so provider settings stay credential-free and a
database dump cannot leak tokens. This mirrors how the Hugging Face CLI
stores its own token (``~/.cache/huggingface/token``).
"""

from __future__ import annotations

from pathlib import Path

from src.common.config import TAM_HOME

SECRETS_DIR = TAM_HOME / "secrets"


def save_secret(name: str, value: str) -> Path:
    """Persist a secret as an owner-only file; returns its path."""
    # Only call sites with fixed names use this; no path separators allowed.
    if "/" in name or name in (".", ".."):
        raise ValueError(f"invalid secret name: {name!r}")
    directory = Path(SECRETS_DIR)
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = directory / name
    path.write_text(value.strip() + "\n")
    path.chmod(0o600)
    return path


def get_secret(name: str) -> str | None:
    path = Path(SECRETS_DIR) / name
    if not path.is_file():
        return None
    value = path.read_text().strip()
    return value or None


def delete_secret(name: str) -> bool:
    path = Path(SECRETS_DIR) / name
    if path.is_file():
        path.unlink()
        return True
    return False
