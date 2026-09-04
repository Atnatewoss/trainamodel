import tempfile
from pathlib import Path
from urllib.parse import urlparse
from src.dataset.loaders.base import BaseLoader
from src.common.types import DataType


class URLLoader(BaseLoader):
    def can_load(self, source: str) -> bool:
        try:
            result = urlparse(source)
            return result.scheme in ("http", "https", "ftp")
        except Exception:
            return False

    def detect_data_type(self) -> DataType:
        return DataType.TABULAR

    def load(self, source: str) -> dict:
        import urllib.request

        parsed = urlparse(source)
        filename = Path(parsed.path).name or "downloaded_file"

        tmp_dir = Path(tempfile.mkdtemp(prefix="tam_"))
        local_path = tmp_dir / filename

        urllib.request.urlretrieve(source, str(local_path))

        return {
            "local_path": str(local_path),
            "source_url": source,
            "size_bytes": local_path.stat().st_size,
        }
