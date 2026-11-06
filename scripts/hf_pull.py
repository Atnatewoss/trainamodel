#!/usr/bin/env python3
"""Downloads a model from Hugging Face Hub.

Picks up a JSON config from stdin:
  { "model_id": "meta-llama/Llama-2-7b" }

Saves to ~/.tam/models/hf_<model_name>/ and emits TAM_RESULT <json> on stdout.
"""

import json
import sys
from datetime import datetime
from pathlib import Path

TAM_DIR = Path.home() / ".tam" / "models"


def error(msg: str) -> None:
    """Print an error JSON to stdout so the API can parse it."""
    print(json.dumps({"error": msg}))


def main() -> int:
    try:
        cfg = json.load(sys.stdin)
    except json.JSONDecodeError as e:
        error(f"Invalid JSON input: {e}")
        return 1

    model_id = cfg.get("model_id", "").strip()

    if not model_id:
        error("model_id is required")
        return 1

    try:
        from huggingface_hub import snapshot_download, model_info
    except ImportError:
        error("huggingface_hub not installed. Run: pip install huggingface_hub")
        return 1

    # Create a safe directory name
    safe_name = model_id.replace("/", "_").replace("\\", "_")
    model_dir = TAM_DIR / f"hf_{safe_name}"
    model_dir.mkdir(parents=True, exist_ok=True)

    try:
        info = model_info(model_id)
    except Exception as e:
        error(f"Could not find model '{model_id}': {e}")
        return 1

    try:
        downloaded_path = snapshot_download(
            repo_id=model_id,
            local_dir=str(model_dir),
            ignore_patterns=["*.md", "*.txt", "*.log", ".git/*"],
        )
    except Exception as e:
        error(f"Failed to download model: {e}")
        return 1

    # Calculate total size
    total_size = 0
    file_count = 0
    for f in Path(downloaded_path).rglob("*"):
        if f.is_file():
            total_size += f.stat().st_size
            file_count += 1

    result = {
        "model_id": model_id,
        "safe_name": safe_name,
        "path": str(downloaded_path),
        "size_bytes": total_size,
        "file_count": file_count,
        "tags": getattr(info, "tags", []) or [],
        "pipeline_tag": getattr(info, "pipeline_tag", None),
        "library_name": None,
    }

    # Try to extract library info from tags
    if result["tags"]:
        for tag in result["tags"]:
            if tag.startswith("library:"):
                result["library_name"] = tag.split(":", 1)[1]

    metadata = {
        "id": f"hf_{safe_name}",
        "dataset_name": model_id,
        "task_type": result["pipeline_tag"] or "unknown",
        "model_class": result["library_name"] or "HuggingFaceModel",
        "target_column": "",
        "num_features": 0,
        "num_classes": 0,
        "label_map": {},
        "epochs": 0,
        "batch_size": 0,
        "lr": 0,
        "optimizer": "",
        "optimizer_kwargs": {},
        "split": {},
        "device": "",
        "history": {},
        "test": {},
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "hf_model_id": model_id,
    }
    (model_dir / "metadata.json").write_text(json.dumps(metadata, indent=2))

    print("\nTAM_RESULT " + json.dumps(result))
    return 0


if __name__ == "__main__":
    sys.exit(main())
