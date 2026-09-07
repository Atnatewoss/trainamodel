#!/usr/bin/env python3
"""Downloads a dataset from Kaggle by identifier (e.g. username/dataset-name).

Picks up a JSON config from stdin:
  { "identifier": "username/dataset-name" }

Saves to ~/.tam/datasets/<name>/ and emits TAM_RESULT <json> on stdout.
"""

import json
import sys
import zipfile
from pathlib import Path

TAM_DIR = Path.home() / ".tam" / "datasets"


def error(msg: str) -> None:
    """Print an error JSON to stdout so the API can parse it."""
    print(json.dumps({"error": msg}))


def main() -> int:
    try:
        cfg = json.load(sys.stdin)
    except json.JSONDecodeError as e:
        error(f"Invalid JSON input: {e}")
        return 1

    identifier = cfg.get("identifier", "").strip()

    if "/" not in identifier:
        error("Invalid identifier. Expected format: username/dataset-name")
        return 1

    owner, dataset_name = identifier.split("/", 1)
    slug = f"{owner}/{dataset_name}"
    download_dir = TAM_DIR / dataset_name

    try:
        from kaggle.api.kaggle_api_extended import KaggleApi
    except ImportError:
        error("kaggle package not installed. Run: pip install kaggle")
        return 1

    api = KaggleApi()
    try:
        api.authenticate()
    except Exception as e:
        error(f"Kaggle authentication failed: {e}. Make sure ~/.kaggle/kaggle.json exists.")
        return 1

    download_dir.mkdir(parents=True, exist_ok=True)

    try:
        api.dataset_download_files(
            dataset=slug,
            path=str(download_dir),
            force=True,
            quiet=True,
        )
    except Exception as e:
        error(f"Failed to download dataset '{slug}': {e}")
        return 1

    # Extract any zip files
    for zf in download_dir.glob("*.zip"):
        try:
            with zipfile.ZipFile(zf, "r") as z:
                z.extractall(download_dir)
            zf.unlink()
        except Exception as e:
            error(f"Failed to extract {zf.name}: {e}")
            return 1

    # Find the main data file
    data_files = list(download_dir.rglob("*.csv")) + \
                 list(download_dir.rglob("*.json")) + \
                 list(download_dir.rglob("*.jsonl")) + \
                 list(download_dir.rglob("*.parquet"))

    if not data_files:
        error("No supported data files found in the downloaded dataset.")
        return 1

    main_file = data_files[0]
    file_size = main_file.stat().st_size

    # Try to get column info
    columns = []
    num_rows = None
    if main_file.suffix == ".csv":
        try:
            import pandas as pd
            df = pd.read_csv(main_file, nrows=5)
            columns = list(df.columns)
            full_df = pd.read_csv(main_file)
            num_rows = len(full_df)
        except Exception:
            pass
    elif main_file.suffix == ".json":
        try:
            import pandas as pd
            df = pd.read_json(main_file, nrows=5)
            columns = list(df.columns)
            full_df = pd.read_json(main_file)
            num_rows = len(full_df)
        except Exception:
            pass

    # Create metadata.json so the datasets API can find this
    import datetime
    metadata = {
        "id": dataset_name,
        "name": dataset_name,
        "source_path": str(main_file),
        "num_rows": num_rows,
        "task_type": None,
        "size_bytes": file_size,
        "columns": [{"name": c} for c in columns],
        "created_at": datetime.datetime.now().isoformat(),
    }
    meta_path = download_dir / "metadata.json"
    meta_path.write_text(json.dumps(metadata, indent=2))

    result = {
        "name": dataset_name,
        "identifier": slug,
        "path": str(main_file),
        "columns": columns,
        "num_rows": num_rows,
        "size_bytes": file_size,
        "files": [str(f.relative_to(download_dir)) for f in data_files],
    }

    print("\nTAM_RESULT " + json.dumps(result))
    return 0


if __name__ == "__main__":
    sys.exit(main())
