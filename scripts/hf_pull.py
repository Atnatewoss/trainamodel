#!/usr/bin/env python3
"""Downloads a model from Hugging Face Hub.

Picks up a JSON config from stdin:
  { "model_id": "meta-llama/Llama-2-7b" }

Saves to ~/.tam/models/hf_<model_name>/ and emits TAM_RESULT <json> on stdout.
"""

import json
import os
import sys
from datetime import datetime
from pathlib import Path

TAM_DIR = Path(os.environ.get("TAM_HOME", Path.home() / ".tam")) / "models"

# Checkpoints saved by this project can be fine-tuned when a Hub repo ships
# them together with their metadata.json.
TAM_MODEL_CLASSES = {"TabularClassifier", "TabularRegressor", "ImageClassifier"}


def error(msg: str) -> None:
    """Print an error JSON to stdout so the API can parse it."""
    print(json.dumps({"error": msg}))


def friendly_error(model_id: str, exc: Exception) -> str:
    """Turn hub exceptions into a next step the user can act on."""
    name = type(exc).__name__
    status = getattr(getattr(exc, "response", None), "status_code", None)
    if "Gated" in name or status in (401, 403):
        return (
            f"'{model_id}' is gated or private. Accept its license on huggingface.co "
            "and set HF_TOKEN before downloading."
        )
    if "NotFound" in name or status == 404:
        return f"'{model_id}' was not found on the Hugging Face Hub. Check the owner/name."
    return f"Could not load '{model_id}' from Hugging Face: {exc}"


def directory_size(path: Path) -> int:
    """Downloaded bytes, excluding Hugging Face's local cache metadata."""
    if not path.exists():
        return 0
    return sum(
        item.stat().st_size
        for item in path.rglob("*")
        if item.is_file() and ".cache" not in item.parts
    )


def count_parameters(model_dir: Path) -> int | None:
    """Count parameters from safetensors headers, falling back to PyTorch weights."""
    total = 0
    found = False

    for path in model_dir.rglob("*.safetensors"):
        try:
            with path.open("rb") as handle:
                header_length = int.from_bytes(handle.read(8), "little")
                header = json.loads(handle.read(header_length))
        except Exception:
            continue
        for key, value in header.items():
            if key == "__metadata__":
                continue
            shape = value.get("shape") or []
            count = 1
            for dimension in shape:
                count *= int(dimension)
            total += count
            found = True

    if found:
        return total

    try:
        import torch

        for path in model_dir.rglob("pytorch_model*.bin"):
            if path.stat().st_size > 1024**3:
                continue
            try:
                state = torch.load(path, map_location="cpu", mmap=True, weights_only=True)
            except Exception:
                # Older checkpoints cannot be memory-mapped; these are small
                # enough (checked above) to load normally.
                state = torch.load(path, map_location="cpu", weights_only=True)
            for value in state.values():
                if hasattr(value, "numel"):
                    total += int(value.numel())
                    found = True
    except Exception:
        pass

    return total if found else None


def tam_metadata(model_dir: Path) -> dict | None:
    """Return checkpoint metadata when the snapshot is a trainable TAM model."""
    if not (model_dir / "model.pt").exists():
        return None
    try:
        meta = json.loads((model_dir / "metadata.json").read_text())
    except (OSError, json.JSONDecodeError):
        return None
    return meta if meta.get("model_class") in TAM_MODEL_CLASSES else None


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
        error("huggingface_hub not installed. Run: pip install -e '.[integrations]'")
        return 1

    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")

    # Create a safe directory name
    safe_name = model_id.replace("/", "_").replace("\\", "_")
    model_dir = TAM_DIR / f"hf_{safe_name}"
    model_dir.mkdir(parents=True, exist_ok=True)

    try:
        info = model_info(model_id, token=token)
    except Exception as e:
        error(friendly_error(model_id, e))
        return 1

    try:
        downloaded_path = snapshot_download(
            repo_id=model_id,
            token=token,
            local_dir=str(model_dir),
            ignore_patterns=["*.md", "*.txt", "*.log", ".git/*"],
        )
    except Exception as e:
        error(friendly_error(model_id, e))
        return 1

    total_size = directory_size(Path(downloaded_path))
    file_count = sum(
        1
        for f in Path(downloaded_path).rglob("*")
        if f.is_file() and ".cache" not in f.parts
    )

    result = {
        "model_id": model_id,
        "safe_name": safe_name,
        "path": str(downloaded_path),
        "size_bytes": total_size,
        "file_count": file_count,
        "num_params": count_parameters(Path(downloaded_path)),
        "tags": getattr(info, "tags", []) or [],
        "pipeline_tag": getattr(info, "pipeline_tag", None),
        "library_name": getattr(info, "library_name", None),
    }

    # Try to extract library info from tags when the Hub did not report it.
    if not result["library_name"] and result["tags"]:
        for tag in result["tags"]:
            if tag.startswith("library:"):
                result["library_name"] = tag.split(":", 1)[1]

    checkpoint_meta = tam_metadata(Path(downloaded_path))
    if checkpoint_meta is not None:
        # Keep the checkpoint's own contract so tam can load and fine-tune it.
        metadata = checkpoint_meta
        result["tam_compatible"] = True
    else:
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
            "tam_compatible": False,
        }

    metadata.update({
        "id": f"hf_{safe_name}",
        "hf_model_id": model_id,
        "size_bytes": total_size,
        "num_params": result["num_params"] or metadata.get("num_params"),
        "created_at": metadata.get("created_at")
        or datetime.now().isoformat(timespec="seconds"),
    })
    (model_dir / "metadata.json").write_text(json.dumps(metadata, indent=2))
    result["tam_compatible"] = bool(checkpoint_meta)

    print("\nTAM_RESULT " + json.dumps(result))
    return 0


if __name__ == "__main__":
    sys.exit(main())
