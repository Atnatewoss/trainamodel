"""Filesystem layout for remote job logs and artifacts.

Logs and large artifacts stay on the filesystem; the database stores only
metadata and references. Layout under the jobs dir (default ~/.tam/remote_jobs):

    {job_id}/logs.txt       full latest logs (overwritten each fetch)
    {job_id}/artifacts/     downloaded artifacts before model registration
"""

from __future__ import annotations

from pathlib import Path

from src.common.config import REMOTE_JOBS_DIR


def job_dir(job_id: str, base_dir: Path = REMOTE_JOBS_DIR) -> Path:
    return Path(base_dir) / job_id


def logs_path(job_id: str, base_dir: Path = REMOTE_JOBS_DIR) -> Path:
    return job_dir(job_id, base_dir) / "logs.txt"


def artifacts_dir(job_id: str, base_dir: Path = REMOTE_JOBS_DIR) -> Path:
    return job_dir(job_id, base_dir) / "artifacts"


def write_logs(job_id: str, text: str, base_dir: Path = REMOTE_JOBS_DIR) -> Path:
    """Write the current full logs; overwriting keeps fetches idempotent."""
    path = logs_path(job_id, base_dir)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    return path


def read_logs(job_id: str, base_dir: Path = REMOTE_JOBS_DIR) -> str | None:
    path = logs_path(job_id, base_dir)
    return path.read_text() if path.exists() else None
