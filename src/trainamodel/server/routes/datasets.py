"""Dataset routes."""

import json
import shutil
import zipfile
from pathlib import Path

import structlog
from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel

router = APIRouter()
log = structlog.get_logger()

TAM_DIR = Path.home() / ".tam" / "datasets"

MAX_FILE_SIZE = 100 * 1024 * 1024  # 100MB

ALLOWED_EXTENSIONS = {
    ".csv", ".json", ".jsonl", ".parquet", ".xlsx", ".tsv",
    ".png", ".jpg", ".jpeg", ".webp", ".gif",
    ".wav", ".mp3", ".flac", ".ogg",
    ".zip", ".tar", ".gz", ".tgz",
    ".txt",
}


class UrlImportRequest(BaseModel):
    url: str


class KaggleImportRequest(BaseModel):
    identifier: str


def _parse_csv_columns(buffer: bytes) -> tuple[list[str], int | None]:
    """Parse CSV columns and row count from buffer."""
    try:
        text = buffer.decode("utf-8")
        lines = text.split("\n").filter(lambda l: l.strip())
        if lines:
            columns = [c.strip().strip('"') for c in lines[0].split(",")]
            num_rows = max(0, len(lines) - 1)
            return columns, num_rows
    except Exception:
        pass
    return [], None


def _save_metadata(dataset_dir: Path, name: str, dataset_id: str, file_path: Path, buffer: bytes, columns: list[str], num_rows: int | None):
    """Save metadata.json for a dataset."""
    metadata = {
        "name": name,
        "id": dataset_id,
        "source_path": str(file_path),
        "num_rows": num_rows,
        "task_type": None,
        "size_bytes": len(buffer),
        "columns": [{"name": c} for c in columns],
        "created_at": __import__("datetime").datetime.now().isoformat(),
    }
    (dataset_dir / "metadata.json").write_text(json.dumps(metadata, indent=2))
    return metadata


@router.get("")
def list_datasets() -> dict:
    log.info("datasets_list_started")
    datasets = []
    if TAM_DIR.exists():
        for d in TAM_DIR.iterdir():
            if not d.is_dir():
                continue
            meta_path = d / "metadata.json"
            if meta_path.exists():
                meta = json.loads(meta_path.read_text())
                datasets.append({
                    "id": meta.get("id", d.name),
                    "name": meta.get("name", d.name),
                    "path": meta.get("source_path", str(d)),
                    "filename": meta.get("source_path", "").split("/")[-1],
                    "columns": [c.get("name", "") for c in meta.get("columns", [])],
                    "num_rows": meta.get("num_rows"),
                    "task_type": meta.get("task_type"),
                    "size_bytes": meta.get("size_bytes", 0),
                })
    log.info("datasets_list_completed", count=len(datasets))
    return {"datasets": datasets}


@router.get("/{dataset_id}")
def get_dataset(dataset_id: str) -> dict:
    log.info("dataset_get_started", dataset_id=dataset_id)
    dataset_dir = TAM_DIR / dataset_id
    meta_path = dataset_dir / "metadata.json"
    if not meta_path.exists():
        log.warning("dataset_not_found", dataset_id=dataset_id)
        raise HTTPException(status_code=404, detail="Dataset not found")

    meta = json.loads(meta_path.read_text())
    log.info("dataset_get_completed", dataset_id=dataset_id, rows=meta.get("num_rows"))
    return {
        "id": meta.get("id", dataset_id),
        "name": meta.get("name", dataset_id),
        "path": meta.get("source_path", str(dataset_dir)),
        "columns": [c.get("name", "") for c in meta.get("columns", [])],
        "num_rows": meta.get("num_rows"),
        "task_type": meta.get("task_type"),
        "size_bytes": meta.get("size_bytes", 0),
    }


@router.delete("/{dataset_id}")
def delete_dataset(dataset_id: str) -> dict:
    log.info("dataset_delete_started", dataset_id=dataset_id)
    dataset_dir = TAM_DIR / dataset_id
    if not dataset_dir.exists():
        log.warning("dataset_not_found", dataset_id=dataset_id)
        raise HTTPException(status_code=404, detail="Dataset not found")
    shutil.rmtree(dataset_dir)
    log.info("dataset_delete_completed", dataset_id=dataset_id)
    return {"deleted": dataset_id}


@router.post("/upload")
async def upload_dataset(file: UploadFile = File(...)) -> dict:
    log.info("dataset_upload_started", filename=file.filename)

    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File too large (max 100MB)")

    ext = "." + (file.filename or "unknown").rsplit(".", 1)[-1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {ext}")

    name = (file.filename or "dataset").rsplit(".", 1)[0].replace("_", " ").replace("-", " ").title()
    dataset_id = name.lower().replace(" ", "_")
    dataset_dir = TAM_DIR / dataset_id
    dataset_dir.mkdir(parents=True, exist_ok=True)

    file_path = dataset_dir / (file.filename or "dataset")
    file_path.write_bytes(content)

    columns, num_rows = _parse_csv_columns(content) if ext == ".csv" else ([], None)
    meta = _save_metadata(dataset_dir, name, dataset_id, file_path, content, columns, num_rows)

    log.info("dataset_upload_completed", dataset_id=dataset_id, rows=num_rows)
    return {
        "dataset": {
            "name": name,
            "id": dataset_id,
            "path": str(file_path),
            "filename": file.filename,
            "columns": columns,
            "num_rows": num_rows,
            "size_bytes": len(content),
        }
    }


@router.post("/url")
async def import_from_url(req: UrlImportRequest) -> dict:
    log.info("dataset_url_import_started", url=req.url)

    import urllib.request
    import tempfile

    try:
        parsed = __import__("urllib.parse", fromlist=["urlparse"]).urlparse(req.url)
        filename = parsed.path.split("/")[-1] or "dataset"
        if "." not in filename:
            filename += ".csv"

        name = filename.rsplit(".", 1)[0].replace("_", " ").replace("-", " ").title()
        dataset_id = name.lower().replace(" ", "_")
        dataset_dir = TAM_DIR / dataset_id
        dataset_dir.mkdir(parents=True, exist_ok=True)

        file_path = dataset_dir / filename
        urllib.request.urlretrieve(req.url, str(file_path))

        content = file_path.read_bytes()
        columns, num_rows = _parse_csv_columns(content) if filename.endswith(".csv") else ([], None)
        meta = _save_metadata(dataset_dir, name, dataset_id, file_path, content, columns, num_rows)

        log.info("dataset_url_import_completed", dataset_id=dataset_id, rows=num_rows)
        return {
            "dataset": {
                "name": name,
                "id": dataset_id,
                "path": str(file_path),
                "filename": filename,
                "columns": columns,
                "num_rows": num_rows,
                "size_bytes": len(content),
            }
        }
    except Exception as e:
        log.exception("dataset_url_import_failed", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/kaggle")
async def import_from_kaggle(req: KaggleImportRequest) -> dict:
    log.info("dataset_kaggle_import_started", identifier=req.identifier)

    import subprocess
    import sys

    project_root = Path(__file__).parent.parent.parent.parent.parent
    script = project_root / "scripts" / "kaggle_import.py"

    if not script.exists():
        raise HTTPException(status_code=500, detail="Kaggle import script not found")

    try:
        proc = subprocess.run(
            [sys.executable, str(script)],
            input=__import__("json").dumps({"identifier": req.identifier}),
            capture_output=True,
            text=True,
            timeout=120,
        )

        if proc.returncode != 0:
            raise HTTPException(status_code=500, detail=proc.stderr or "Kaggle import failed")

        output = proc.stdout.strip()
        if output.startswith("TAM_RESULT "):
            result = json.loads(output[len("TAM_RESULT "):])
        else:
            result = json.loads(output)

        if "error" in result:
            raise HTTPException(status_code=500, detail=result["error"])

        log.info("dataset_kaggle_import_completed", identifier=req.identifier)
        return {"dataset": result}
    except subprocess.TimeoutExpired:
        raise HTTPException(status_code=500, detail="Kaggle import timed out")
    except Exception as e:
        log.exception("dataset_kaggle_import_failed", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))
