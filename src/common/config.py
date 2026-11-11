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
