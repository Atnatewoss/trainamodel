"""Dataset routes."""

import json
import threading
import uuid
from dataclasses import dataclass
from pathlib import Path

import structlog
from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel

from src.services.dataset import DatasetService, DatasetNotFoundError
from src.services.dataset_query import DatasetQueryError, query_dataset
from src.dataset.loaders.url import URLLoader
from src.dataset.huggingface import download_dataset_file

router = APIRouter()
log = structlog.get_logger()

svc = DatasetService()

MAX_FILE_SIZE = 100 * 1024 * 1024  # 100MB

ALLOWED_EXTENSIONS = {
    ".csv", ".json", ".jsonl", ".parquet", ".xlsx", ".tsv",
    ".png", ".jpg", ".jpeg", ".webp", ".gif",
    ".wav", ".mp3", ".flac", ".ogg",
    ".zip", ".tar", ".gz", ".bz2", ".tgz",
    ".txt",
}


class UrlImportRequest(BaseModel):
    url: str


class KaggleImportRequest(BaseModel):
    identifier: str


class HuggingFaceImportRequest(BaseModel):
    repo_id: str
    file_path: str | None = None
    revision: str | None = None


class DatasetQueryRequest(BaseModel):
    sql: str
    limit: int = 100


@dataclass
class HFDatasetJob:
    id: str
    repo_id: str
    status: str = "running"
    percent: int = 0
    downloaded_bytes: int = 0
    total_bytes: int = 0
    dataset: dict | None = None
    error: str | None = None


_hf_dataset_jobs: dict[str, HFDatasetJob] = {}
_hf_dataset_jobs_lock = threading.Lock()


@router.get("")
def list_datasets() -> dict:
    log.info("datasets_list_started")
    datasets = svc.list()
    log.info("datasets_list_completed", count=len(datasets))
    return {"datasets": datasets}


@router.get("/{dataset_id}")
def get_dataset(dataset_id: str) -> dict:
    log.info("dataset_get_started", dataset_id=dataset_id)
    try:
        meta = svc.get(dataset_id)
    except DatasetNotFoundError:
        log.warning("dataset_not_found", dataset_id=dataset_id)
        raise HTTPException(status_code=404, detail="Dataset not found")
    log.info("dataset_get_completed", dataset_id=dataset_id, rows=meta.get("num_rows"))
    return {
        "id": meta.get("id", dataset_id),
        "name": meta.get("name", dataset_id),
        "path": meta.get("source_path", ""),
        "columns": meta.get("columns", []),
        "num_rows": meta.get("num_rows"),
        "task_type": meta.get("task_type"),
        "size_bytes": meta.get("size_bytes", 0),
        "created_at": meta.get("created_at", ""),
    }


@router.post("/{dataset_id}/query")
def query_dataset_preview(dataset_id: str, request: DatasetQueryRequest) -> dict:
    """Run a bounded, read-only DuckDB query with the dataset exposed as ``dataset``."""
    try:
        source = svc.get_source_path(dataset_id)
        return query_dataset(source, request.sql, limit=request.limit)
    except DatasetNotFoundError:
        raise HTTPException(status_code=404, detail="Dataset not found")
    except DatasetQueryError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/{dataset_id}")
def delete_dataset(dataset_id: str) -> dict:
    log.info("dataset_delete_started", dataset_id=dataset_id)
    try:
        svc.delete(dataset_id)
    except DatasetNotFoundError:
        log.warning("dataset_not_found", dataset_id=dataset_id)
        raise HTTPException(status_code=404, detail="Dataset not found")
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
    dataset_dir = Path.home() / ".tam" / "datasets" / dataset_id
    dataset_dir.mkdir(parents=True, exist_ok=True)

    file_path = dataset_dir / (file.filename or "dataset")
    file_path.write_bytes(content)

    columns, num_rows = _inspect_dataset_file(file_path, content)
    _save_metadata(dataset_dir, name, dataset_id, file_path, content, columns, num_rows)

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

    try:
        downloaded = URLLoader(max_size_bytes=MAX_FILE_SIZE).load(req.url)
        file_path = Path(downloaded["local_path"])
        filename = file_path.name
        ext = file_path.suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail="URL must point to a supported file or archive with an extension",
            )

        name = filename.rsplit(".", 1)[0].replace("_", " ").replace("-", " ").title()
        dataset_id = name.lower().replace(" ", "_")
        dataset_dir = Path.home() / ".tam" / "datasets" / dataset_id
        dataset_dir.mkdir(parents=True, exist_ok=True)
        content = file_path.read_bytes()
        columns, num_rows = _inspect_dataset_file(file_path, content)
        _save_metadata(dataset_dir, name, dataset_id, file_path, content, columns, num_rows)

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
    except HTTPException:
        raise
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


def _import_huggingface_dataset(
    repo_id: str,
    requested_file_path: str | None,
    revision: str | None,
    tqdm_class=None,
) -> dict:
    dataset_id = "hf_" + "_".join(
        part for part in repo_id.replace("/", "_").replace("-", "_").split("_") if part
    )
    dataset_dir = Path.home() / ".tam" / "datasets" / dataset_id
    file_path = download_dataset_file(
        repo_id,
        destination=dataset_dir,
        file_path=requested_file_path,
        revision=revision,
        tqdm_class=tqdm_class,
    )
    content = file_path.read_bytes()
    columns, num_rows = _inspect_dataset_file(file_path, content)
    name = f"Hugging Face: {repo_id}"
    _save_metadata(dataset_dir, name, dataset_id, file_path, content, columns, num_rows)
    log.info("dataset_huggingface_import_completed", repo_id=repo_id, dataset_id=dataset_id)
    return {
        "name": name,
        "id": dataset_id,
        "path": str(file_path),
        "filename": file_path.name,
        "columns": columns,
        "num_rows": num_rows,
        "size_bytes": len(content),
    }


def _job_tqdm(job: HFDatasetJob):
    from tqdm.auto import tqdm as base_tqdm

    class JobTqdm(base_tqdm):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            if self.total:
                job.total_bytes = int(self.total)

        def update(self, n=1):
            result = super().update(n)
            job.downloaded_bytes = int(self.n)
            if job.total_bytes:
                job.percent = min(99, int(self.n / job.total_bytes * 100))
            return result

    return JobTqdm


def _run_huggingface_job(job_id: str, req: HuggingFaceImportRequest) -> None:
    job = _hf_dataset_jobs.get(job_id)
    if not job:
        return
    try:
        job.dataset = _import_huggingface_dataset(
            job.repo_id,
            req.file_path,
            req.revision,
            tqdm_class=_job_tqdm(job),
        )
        job.status = "done"
        job.percent = 100
        if job.dataset.get("size_bytes"):
            job.downloaded_bytes = int(job.dataset["size_bytes"])
            job.total_bytes = max(job.total_bytes, job.downloaded_bytes)
    except Exception as exc:
        job.status = "error"
        job.error = str(exc)
        log.exception("dataset_huggingface_import_failed", repo_id=job.repo_id, error=str(exc))


def _job_payload(job: HFDatasetJob) -> dict:
    return {
        "id": job.id,
        "repo_id": job.repo_id,
        "status": job.status,
        "percent": job.percent,
        "downloaded_bytes": job.downloaded_bytes,
        "total_bytes": job.total_bytes,
        "dataset": job.dataset,
        "error": job.error,
    }


@router.get("/huggingface/jobs/{job_id}")
def get_huggingface_job(job_id: str) -> dict:
    with _hf_dataset_jobs_lock:
        job = _hf_dataset_jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Hugging Face import job not found")
    return _job_payload(job)


@router.post("/huggingface/jobs", status_code=202)
def start_huggingface_job(req: HuggingFaceImportRequest) -> dict:
    repo_id = req.repo_id.strip()
    if repo_id.count("/") != 1:
        raise HTTPException(
            status_code=400,
            detail="Hugging Face dataset ID must use the form owner/dataset",
        )
    job_id = str(uuid.uuid4())
    with _hf_dataset_jobs_lock:
        _hf_dataset_jobs[job_id] = HFDatasetJob(id=job_id, repo_id=repo_id)
    threading.Thread(
        target=_run_huggingface_job,
        args=(job_id, req),
        daemon=True,
        name=f"hf-dataset-{job_id[:8]}",
    ).start()
    return {"job_id": job_id, "status": "running"}


@router.post("/huggingface")
async def import_from_huggingface(req: HuggingFaceImportRequest) -> dict:
    """Import one public tabular file from a Hugging Face dataset repository."""
    repo_id = req.repo_id.strip()
    log.info("dataset_huggingface_import_started", repo_id=repo_id)
    try:
        return {"dataset": _import_huggingface_dataset(repo_id, req.file_path, req.revision)}
    except Exception as exc:
        log.exception("dataset_huggingface_import_failed", repo_id=repo_id, error=str(exc))
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _inspect_dataset_file(file_path: Path, buffer: bytes) -> tuple[list[str], int | None]:
    """Read columns and row count from a tabular file when the format allows it."""
    suffix = file_path.suffix.lower()
    if suffix in {".csv", ".tsv", ".json", ".jsonl", ".parquet", ".xlsx"}:
        try:
            import pandas as pd

            if suffix == ".csv":
                frame = pd.read_csv(file_path)
            elif suffix == ".tsv":
                frame = pd.read_csv(file_path, sep="\t")
            elif suffix == ".json":
                frame = pd.read_json(file_path)
            elif suffix == ".jsonl":
                frame = pd.read_json(file_path, lines=True)
            elif suffix == ".parquet":
                frame = pd.read_parquet(file_path)
            else:
                frame = pd.read_excel(file_path)
            return [str(column) for column in frame.columns], int(len(frame))
        except Exception:
            if suffix == ".csv":
                return _parse_csv_columns(buffer)
    return [], None


def _parse_csv_columns(buffer: bytes) -> tuple[list[str], int | None]:
    """Parse CSV columns and row count from buffer."""
    try:
        text = buffer.decode("utf-8")
        lines = [l for l in text.split("\n") if l.strip()]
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
