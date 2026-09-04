import tarfile
import tempfile
from pathlib import Path
from src.dataset.loaders.base import BaseLoader
from src.common.types import DataType

ARCHIVE_EXTENSIONS = {".zip", ".tar", ".tar.gz", ".tgz", ".tar.bz2"}


class ArchiveLoader(BaseLoader):
    def can_load(self, source: Path) -> bool:
        if source.is_file():
            return source.suffix.lower() in ARCHIVE_EXTENSIONS
        if source.suffix.lower() == ".gz" and source.stem.endswith(".tar"):
            return True
        return False

    def detect_data_type(self) -> DataType:
        return DataType.TABULAR

    def load(self, source: Path) -> dict:
        import zipfile

        tmp_dir = Path(tempfile.mkdtemp(prefix="tam_"))

        if source.suffix.lower() == ".zip":
            with zipfile.ZipFile(source, "r") as z:
                z.extractall(tmp_dir)
        elif source.name.endswith(".tar.gz") or source.name.endswith(".tgz"):
            with tarfile.open(source, "r:gz") as t:
                t.extractall(tmp_dir)
        elif source.name.endswith(".tar.bz2"):
            with tarfile.open(source, "r:bz2") as t:
                t.extractall(tmp_dir)
        elif source.suffix.lower() == ".tar":
            with tarfile.open(source, "r") as t:
                t.extractall(tmp_dir)
        else:
            raise ValueError(f"Unsupported archive format: {source.suffix}")

        extracted = list(tmp_dir.iterdir())
        if len(extracted) == 1 and extracted[0].is_dir():
            content_dir = extracted[0]
        else:
            content_dir = tmp_dir

        return {
            "extracted_to": str(content_dir),
            "content_dir": content_dir,
            "source_path": str(source),
            "size_bytes": source.stat().st_size,
        }
