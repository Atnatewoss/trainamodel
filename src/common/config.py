import os
from pathlib import Path


TAM_HOME = Path(os.environ.get("TAM_HOME", Path.home() / ".tam"))
DATASETS_DIR = TAM_HOME / "datasets"
CACHE_DIR = TAM_HOME / "cache"
MODELS_DIR = TAM_HOME / "models"
REMOTE_JOBS_DIR = TAM_HOME / "remote_jobs"



def ensure_dirs():
    for d in [DATASETS_DIR, CACHE_DIR, MODELS_DIR, REMOTE_JOBS_DIR]:
        d.mkdir(parents=True, exist_ok=True)


import os as _os

def _env_int(name, default):
    raw = _os.environ.get(name)
    if raw is None or raw == "":
        return default
    try:
        return int(raw)
    except ValueError:
        raise ValueError(f"{name} must be an integer, got {raw!r}")

def _env_float(name, default):
    raw = _os.environ.get(name)
    if raw is None or raw == "":
        return default
    try:
        return float(raw)
    except ValueError:
        raise ValueError(f"{name} must be a number, got {raw!r}")

TAM_REMOTE_MAX_CONCURRENT_JOBS = _env_int("TAM_REMOTE_MAX_CONCURRENT_JOBS", 2)
TAM_REMOTE_MAX_SUBMISSIONS_PER_HOUR = _env_int("TAM_REMOTE_MAX_SUBMISSIONS_PER_HOUR", 5)
TAM_REMOTE_MAX_SUBMISSIONS_PER_DAY = _env_int("TAM_REMOTE_MAX_SUBMISSIONS_PER_DAY", 20)
TAM_REMOTE_MAX_TIMEOUT_SECONDS = _env_float("TAM_REMOTE_MAX_TIMEOUT_SECONDS", 6 * 3600)
TAM_REMOTE_MAX_RETRIES = _env_int("TAM_REMOTE_MAX_RETRIES", 3)
