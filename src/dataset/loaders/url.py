from pathlib import Path
from urllib.parse import urlparse

from src.common.config import CACHE_DIR
from src.dataset.loaders.base import BaseLoader
from src.common.types import DataType


class URLLoader(BaseLoader):
    def __init__(self, max_size_bytes: int | None = None):
        self.max_size_bytes = max_size_bytes

    def can_load(self, source: str) -> bool:
        try:
            result = urlparse(source)
            return result.scheme in ("http", "https", "ftp")
        except Exception:
            return False

    def detect_data_type(self) -> DataType:
        return DataType.TABULAR

    def load(self, source: str) -> dict:
        import pooch

        cache_dir = CACHE_DIR / "downloads"
        cache_dir.mkdir(parents=True, exist_ok=True)
        local_path = Path(
            pooch.retrieve(
                url=source,
                known_hash=None,
                path=cache_dir,
                progressbar=False,
            )
        )

        if self.max_size_bytes is not None and local_path.stat().st_size > self.max_size_bytes:
            local_path.unlink(missing_ok=True)
            raise ValueError(
                f"Downloaded file too large (max {self.max_size_bytes // (1024 * 1024)}MB)"
            )

        return {
            "local_path": str(local_path),
            "source_url": source,
            "size_bytes": local_path.stat().st_size,
        }
