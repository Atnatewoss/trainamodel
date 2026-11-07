"""Small adapter for importing one public Hugging Face dataset file."""

from pathlib import Path

from src.dataset.loaders.tabular import TABULAR_EXTENSIONS


def download_dataset_file(
    repo_id: str,
    *,
    destination: Path,
    file_path: str | None = None,
    revision: str | None = None,
    tqdm_class=None,
) -> Path:
    """Download a supported file from a public Hub dataset repository.

    Repositories often contain several splits. Requiring an explicit path when
    there is more than one trainable file avoids silently choosing the wrong
    split.
    """
    try:
        from huggingface_hub import HfApi, hf_hub_download
    except ImportError as exc:
        raise RuntimeError(
            "Hugging Face support is not installed. Run: pip install -e '.[integrations]'"
        ) from exc

    if repo_id.count("/") != 1:
        raise ValueError("Hugging Face dataset ID must use the form owner/dataset")

    api = HfApi()
    files = api.list_repo_files(repo_id=repo_id, repo_type="dataset", revision=revision)
    supported = sorted(path for path in files if Path(path).suffix.lower() in TABULAR_EXTENSIONS)

    if file_path:
        if file_path not in supported:
            raise ValueError("Selected file is not a supported file in this Hugging Face dataset")
        selected = file_path
    elif len(supported) == 1:
        selected = supported[0]
    elif not supported:
        raise ValueError("No supported tabular files found in this Hugging Face dataset")
    else:
        options = ", ".join(supported[:12])
        suffix = "" if len(supported) <= 12 else ", ..."
        raise ValueError(
            f"Hugging Face dataset has multiple supported files. Set file_path to one of: {options}{suffix}"
        )

    destination.mkdir(parents=True, exist_ok=True)
    return Path(
        hf_hub_download(
            repo_id=repo_id,
            repo_type="dataset",
            filename=selected,
            revision=revision,
            local_dir=destination,
            tqdm_class=tqdm_class,
        )
    )
