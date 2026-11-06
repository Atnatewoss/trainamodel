import json
from pathlib import Path
from src.dataset.loaders.base import BaseLoader
from src.common.types import DataType, ColumnInfo


TABULAR_EXTENSIONS = {".csv", ".json", ".jsonl", ".parquet", ".xlsx", ".tsv"}


class TabularLoader(BaseLoader):
    def can_load(self, source: Path) -> bool:
        if source.is_file():
            return source.suffix.lower() in TABULAR_EXTENSIONS
        if source.is_dir():
            csv_files = list(source.glob("*.csv")) + list(source.glob("*.json"))
            return len(csv_files) > 0
        return False

    def detect_data_type(self) -> DataType:
        return DataType.TABULAR

    def load(self, source: Path) -> dict:
        if source.is_dir():
            return self._load_directory(source)
        return self._load_file(source)

    def _load_file(self, path: Path) -> dict:
        ext = path.suffix.lower()

        if ext == ".csv" or ext == ".tsv":
            return self._load_csv(path)
        elif ext == ".json":
            return self._load_json(path)
        elif ext == ".jsonl":
            return self._load_jsonl(path)
        elif ext == ".parquet":
            return self._load_parquet(path)
        elif ext == ".xlsx":
            return self._load_excel(path)
        else:
            raise ValueError(f"Unsupported tabular format: {ext}")

    def _load_csv(self, path: Path) -> dict:
        import polars as pl

        df = self._polars_to_pandas(pl.read_csv(path, separator="\t" if path.suffix.lower() == ".tsv" else ","))
        return self._dataframe_to_dict(df, str(path))

    def _load_json(self, path: Path) -> dict:
        import pandas as pd

        with open(path) as f:
            data = json.load(f)

        if isinstance(data, list):
            df = pd.DataFrame(data)
        elif isinstance(data, dict):
            if "data" in data:
                df = pd.DataFrame(data["data"])
            elif "features" in data:
                df = pd.DataFrame(data["features"])
            else:
                df = pd.DataFrame(data)
        else:
            raise ValueError("JSON must be a list of records or an object with data/features")

        return self._dataframe_to_dict(df, str(path))

    def _load_jsonl(self, path: Path) -> dict:
        import polars as pl

        df = self._polars_to_pandas(pl.read_ndjson(path))
        return self._dataframe_to_dict(df, str(path))

    def _load_parquet(self, path: Path) -> dict:
        import polars as pl

        df = self._polars_to_pandas(pl.read_parquet(path))
        return self._dataframe_to_dict(df, str(path))

    def _load_excel(self, path: Path) -> dict:
        import pandas as pd

        df = pd.read_excel(path)
        return self._dataframe_to_dict(df, str(path))

    def _load_directory(self, dir_path: Path) -> dict:
        csv_files = list(dir_path.glob("*.csv"))
        if csv_files:
            return self._load_csv(csv_files[0])

        json_files = list(dir_path.glob("*.json"))
        if json_files:
            return self._load_json(json_files[0])

        raise ValueError(f"No tabular files found in {dir_path}")

    @staticmethod
    def _polars_to_pandas(frame):
        """Convert a Polars frame without requiring the optional PyArrow bridge."""
        import pandas as pd

        return pd.DataFrame(frame.to_dicts())

    def _dataframe_to_dict(self, df, source_path: str) -> dict:
        columns = []
        for col in df.columns:
            dtype = str(df[col].dtype)
            if "int" in dtype:
                col_type = "int"
            elif "float" in dtype:
                col_type = "float"
            elif "bool" in dtype:
                col_type = "bool"
            else:
                col_type = "str"

            columns.append(
                ColumnInfo(
                    name=str(col),
                    dtype=col_type,
                    nullable=bool(df[col].isnull().any()),
                    unique_count=int(df[col].nunique()),
                )
            )

        return {
            "dataframe": df,
            "columns": columns,
            "num_rows": len(df),
            "source_path": source_path,
            "size_bytes": Path(source_path).stat().st_size if Path(source_path).exists() else 0,
        }
