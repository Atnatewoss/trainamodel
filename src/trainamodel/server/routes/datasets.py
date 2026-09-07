"""Dataset routes."""

import json
import shutil
from pathlib import Path

import structlog
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()
log = structlog.get_logger()

TAM_DIR = Path.home() / ".tam" / "datasets"


class DatasetInfo(BaseModel):
    id: str
    name: str
    path: str
    filename: str
    columns: list[str]
    num_rows: int | None
    task_type: str | None
    size_bytes: int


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
