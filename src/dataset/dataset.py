import json
import hashlib
from pathlib import Path
from datetime import datetime

from src.common.types import DataType, DatasetMetadata, TaskType
from src.common.config import DATASETS_DIR, ensure_dirs
from src.dataset.loaders import TabularLoader, ImageLoader, AudioLoader, ArchiveLoader, URLLoader
from src.dataset.validators import DatasetValidator, auto_detect_task


class Dataset:
    def __init__(self, source: str, name: str | None = None, target_column: str | None = None):
        self.source = source
        self.name = name or Path(source).stem
        self.target_column = target_column
        self._loaded_data = None
        self._metadata = None
        self._loader = None

    def load(self) -> "Dataset":
        ensure_dirs()
        source_path = Path(self.source)

        if URLLoader().can_load(self.source):
            self._loader = URLLoader()
            downloaded = self._loader.load(self.source)
            source_path = Path(downloaded["local_path"])

        if source_path.suffix.lower() in {".zip", ".tar", ".tar.gz", ".tgz", ".tar.bz2"}:
            archive_loader = ArchiveLoader()
            if archive_loader.can_load(source_path):
                extracted = archive_loader.load(source_path)
                source_path = Path(extracted["extracted_to"])

        self._detect_and_load(source_path)
        self._validate()
        self._save_metadata()

        return self

    def _detect_and_load(self, source_path: Path):
        loaders = [ImageLoader(), AudioLoader(), TabularLoader()]

        for loader in loaders:
            if loader.can_load(source_path):
                self._loader = loader
                self._loaded_data = loader.load(source_path)
                return

        raise ValueError(
            f"Could not detect dataset type for: {source_path}\n"
            f"Supported formats: CSV, JSON, JSONL, Parquet, images (png/jpg), audio (wav/mp3)"
        )

    def _validate(self):
        validator = DatasetValidator()
        data_type = self._loader.detect_data_type()
        result = validator.validate(self._loaded_data, data_type)

        if not result.valid:
            raise ValueError(f"Dataset validation failed:\n" + "\n".join(result.errors))

        if result.warnings:
            for w in result.warnings:
                print(f"  Warning: {w}")

        self._build_metadata(data_type)

    def _build_metadata(self, data_type: DataType):
        dataset_id = self._generate_id()

        self._metadata = DatasetMetadata(
            id=dataset_id,
            name=self.name,
            data_type=data_type,
            num_rows=self._loaded_data.get("num_rows", 0),
            columns=self._loaded_data.get("columns", []),
            target_column=self.target_column,
            label_map=self._loaded_data.get("label_map"),
            source_path=self.source,
            created_at=datetime.now().isoformat(),
            size_bytes=self._loaded_data.get("size_bytes", 0),
        )

        self._metadata.task_type = auto_detect_task(self._metadata)

    def _generate_id(self) -> str:
        content = f"{self.source}{self.name}"
        return hashlib.md5(content.encode()).hexdigest()[:12]

    def _save_metadata(self):
        meta_dir = DATASETS_DIR / self._metadata.id
        meta_dir.mkdir(parents=True, exist_ok=True)

        meta = {
            "id": self._metadata.id,
            "name": self._metadata.name,
            "data_type": self._metadata.data_type.value,
            "task_type": self._metadata.task_type.value if self._metadata.task_type else None,
            "num_rows": self._metadata.num_rows,
            "columns": [
                {
                    "name": c.name,
                    "dtype": c.dtype,
                    "nullable": c.nullable,
                    "unique_count": c.unique_count,
                }
                for c in self._metadata.columns
            ],
            "target_column": self._metadata.target_column,
            "label_map": self._metadata.label_map,
            "source_path": self._metadata.source_path,
            "created_at": self._metadata.created_at,
            "size_bytes": self._metadata.size_bytes,
        }

        with open(meta_dir / "metadata.json", "w") as f:
            json.dump(meta, f, indent=2)

    @property
    def metadata(self) -> DatasetMetadata:
        if self._metadata is None:
            raise RuntimeError("Dataset not loaded. Call .load() first.")
        return self._metadata

    @property
    def data(self) -> dict:
        if self._loaded_data is None:
            raise RuntimeError("Dataset not loaded. Call .load() first.")
        return self._loaded_data

    def __repr__(self) -> str:
        if self._metadata:
            return (
                f"Dataset(name='{self._metadata.name}', "
                f"type={self._metadata.data_type.value}, "
                f"task={self._metadata.task_type.value if self._metadata.task_type else 'auto'}, "
                f"rows={self._metadata.num_rows})"
            )
        return f"Dataset(source='{self.source}', not loaded)"
