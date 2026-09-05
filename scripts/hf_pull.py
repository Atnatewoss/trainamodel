#!/usr/bin/env python3
"""Downloads a model from Hugging Face Hub.

Picks up a JSON config from stdin:
  { "model_id": "meta-llama/Llama-2-7b" }

Saves to ~/.tam/models/hf_<model_name>/ and emits TAM_RESULT <json> on stdout.
"""

import json
import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

TAM_DIR = Path.home() / ".tam" / "models"


def main() -> int:
    cfg = json.load(sys.stdin)
    model_id = cfg.get("model_id", "").strip()

    if not model_id:
        print(json.dumps({"error": "model_id is required"}))
        return 1

    try:
        from huggingface_hub import snapshot_download, model_info
    except ImportError:
        print(json.dumps({"error": "huggingface_hub not installed. Run: pip install huggingface_hub"}))
        return 1

    # Create a safe directory name
    safe_name = model_id.replace("/", "_").replace("\\", "_")
    model_dir = TAM_DIR / f"hf_{safe_name}"
    model_dir.mkdir(parents=True, exist_ok=True)

    try:
        info = model_info(model_id)
    except Exception as e:
        print(json.dumps({"error": f"Could not find model '{model_id}': {e}"}))
        return 1

    try:
        downloaded_path = snapshot_download(
            repo_id=model_id,
            local_dir=str(model_dir),
            ignore_patterns=["*.md", "*.txt", "*.log", ".git/*"],
        )
    except Exception as e:
        print(json.dumps({"error": f"Failed to download model: {e}"}))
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

    print("\nTAM_RESULT " + json.dumps(result))
    return 0


if __name__ == "__main__":
    sys.exit(main())
