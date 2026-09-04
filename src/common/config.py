import os
from pathlib import Path
from dataclasses import dataclass
from typing import Optional


TAM_HOME = Path(os.environ.get("TAM_HOME", Path.home() / ".tam"))
DATASETS_DIR = TAM_HOME / "datasets"
CACHE_DIR = TAM_HOME / "cache"
MODELS_DIR = TAM_HOME / "models"


@dataclass
class DatasetConfig:
    source: str  # file path, URL, or folder
    name: Optional[str] = None
    target_column: Optional[str] = None
    task_type: Optional[str] = None  # auto-detect if None
    device: str = "auto"
    batch_size: int = 32
    epochs: int = 10
    learning_rate: float = 0.001
    test_split: float = 0.2
    val_split: float = 0.1


def ensure_dirs():
    for d in [DATASETS_DIR, CACHE_DIR, MODELS_DIR]:
        d.mkdir(parents=True, exist_ok=True)
