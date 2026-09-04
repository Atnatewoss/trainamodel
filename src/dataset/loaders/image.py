from pathlib import Path
from src.dataset.loaders.base import BaseLoader
from src.common.types import DataType, ColumnInfo

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif"}


class ImageLoader(BaseLoader):
    def can_load(self, source: Path) -> bool:
        if not source.is_dir():
            return False
        return self._has_image_structure(source)

    def detect_data_type(self) -> DataType:
        return DataType.IMAGE

    def load(self, source: Path) -> dict:
        if not source.is_dir():
            raise ValueError(f"Image source must be a directory: {source}")

        structure = self._detect_structure(source)

        if structure == "class_folders":
            return self._load_class_folders(source)
        elif structure == "manifest":
            return self._load_manifest(source)
        else:
            raise ValueError(
                f"Expected directory structure: class_name/image.png "
                f"or a manifest.json/csv mapping files to labels"
            )

    def _has_image_structure(self, dir_path: Path) -> bool:
        structure = self._detect_structure(dir_path)
        return structure is not None

    def _detect_structure(self, dir_path: Path) -> str | None:
        manifest_json = dir_path / "manifest.json"
        manifest_csv = dir_path / "manifest.csv"

        if manifest_json.exists() or manifest_csv.exists():
            return "manifest"

        for item in dir_path.iterdir():
            if item.is_dir():
                image_files = [
                    f for f in item.iterdir()
                    if f.is_file() and f.suffix.lower() in IMAGE_EXTENSIONS
                ]
                if image_files:
                    return "class_folders"

        return None

    def _load_class_folders(self, dir_path: Path) -> dict:
        images = []
        labels = []
        class_names = []

        for class_dir in sorted(dir_path.iterdir()):
            if not class_dir.is_dir():
                continue

            class_names.append(class_dir.name)
            class_idx = len(class_names) - 1

            for img_file in class_dir.iterdir():
                if img_file.is_file() and img_file.suffix.lower() in IMAGE_EXTENSIONS:
                    images.append(str(img_file))
                    labels.append(class_idx)

        label_map = {name: idx for idx, name in enumerate(class_names)}

        columns = [
            ColumnInfo(name="image_path", dtype="str", unique_count=len(images)),
            ColumnInfo(name="label", dtype="int", unique_count=len(class_names)),
        ]

        total_size = sum(Path(p).stat().st_size for p in images if Path(p).exists())

        return {
            "files": images,
            "labels": labels,
            "columns": columns,
            "num_rows": len(images),
            "source_path": str(dir_path),
            "label_map": label_map,
            "class_names": class_names,
            "size_bytes": total_size,
        }

    def _load_manifest(self, dir_path: Path) -> dict:
        import json
        import pandas as pd

        manifest_json = dir_path / "manifest.json"
        manifest_csv = dir_path / "manifest.csv"

        if manifest_json.exists():
            with open(manifest_json) as f:
                data = json.load(f)
            df = pd.DataFrame(data)
        elif manifest_csv.exists():
            df = pd.read_csv(manifest_csv)
        else:
            raise ValueError("No manifest found")

        if "image" not in df.columns and "file" not in df.columns:
            raise ValueError("Manifest must have 'image' or 'file' column")

        image_col = "image" if "image" in df.columns else "file"
        label_col = "label" if "label" in df.columns else None

        images = []
        labels = []
        label_map = {}

        if label_col:
            unique_labels = sorted(df[label_col].unique())
            label_map = {name: idx for idx, name in enumerate(unique_labels)}

        for _, row in df.iterrows():
            img_path = dir_path / row[image_col]
            images.append(str(img_path))
            if label_col:
                labels.append(label_map[row[label_col]])

        columns = [
            ColumnInfo(name="image_path", dtype="str", unique_count=len(images)),
        ]
        if label_col:
            columns.append(
                ColumnInfo(name="label", dtype="int", unique_count=len(label_map))
            )

        total_size = sum(Path(p).stat().st_size for p in images if Path(p).exists())

        return {
            "files": images,
            "labels": labels if label_col else [],
            "columns": columns,
            "num_rows": len(images),
            "source_path": str(dir_path),
            "label_map": label_map if label_col else None,
            "class_names": list(label_map.keys()) if label_col else [],
            "size_bytes": total_size,
        }
