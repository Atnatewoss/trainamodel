"""Code generator for TAM client libraries."""

import json
from pathlib import Path


def generate_python_client(model_dir: str | Path, output_path: str | Path | None = None) -> str:
    """Generate a Python client for a trained model.

    Args:
        model_dir: Path to the model directory
        output_path: Optional path to write the generated file

    Returns:
        Generated Python code as a string
    """
    model_dir = Path(model_dir)
    meta_path = model_dir / "metadata.json"

    if not meta_path.exists():
        raise FileNotFoundError(f"Metadata not found: {meta_path}")

    with open(meta_path) as f:
        metadata = json.load(f)

    task_type = metadata.get("task_type", "regression")
    model_name = metadata.get("dataset_name", "model")
    model_path = str(model_dir)
    example_input = _generate_example_input(metadata)

    from src.client.templates.python.template import PYTHON_TEMPLATE

    code = PYTHON_TEMPLATE.replace("{{ model_name }}", model_name)
    code = code.replace("{{ model_path }}", model_path)
    code = code.replace("{{ example_input }}", example_input)
    code = code.replace("{{ task_type }}", task_type)

    if output_path:
        output_path = Path(output_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        with open(output_path, "w") as f:
            f.write(code)

    return code


def generate_typescript_client(model_dir: str | Path, output_path: str | Path | None = None) -> str:
    """Generate a TypeScript client for a trained model.

    Args:
        model_dir: Path to the model directory
        output_path: Optional path to write the generated file

    Returns:
        Generated TypeScript code as a string
    """
    model_dir = Path(model_dir)
    meta_path = model_dir / "metadata.json"

    if not meta_path.exists():
        raise FileNotFoundError(f"Metadata not found: {meta_path}")

    with open(meta_path) as f:
        metadata = json.load(f)

    model_name = metadata.get("dataset_name", "model")
    model_id = model_dir.name
    client_name = "".join(part.capitalize() for part in model_name.replace("-", "_").split("_")) or "model"

    from src.client.templates.typescript.template import TYPESCRIPT_TEMPLATE

    code = TYPESCRIPT_TEMPLATE.replace("{{ model_name }}", model_name)
    code = code.replace("{{ model_id }}", model_id)
    code = code.replace("{{ client_name }}", client_name[:1].lower() + client_name[1:])
    code = code.replace("{{ base_url }}", "http://127.0.0.1:8000")

    if output_path:
        output_path = Path(output_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        with open(output_path, "w") as f:
            f.write(code)

    return code


def _generate_example_input(metadata: dict) -> str:
    """Generate an example input dict from metadata."""
    feature_count = max(1, int(metadata.get("num_features") or 2))
    example = {f"feature_{index}": float(index) for index in range(1, feature_count + 1)}

    return json.dumps(example, indent=4)
