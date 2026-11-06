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

    model_name = metadata.get("dataset_name", "model")
    code = f'''"""Generated tam Python client for {model_name}."""

from src.client.base import TAMModel

MODEL_DIR = {str(model_dir)!r}


def load_model() -> TAMModel:
    """Load this model from its generated model directory."""
    return TAMModel.load(MODEL_DIR)
'''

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
    fields = metadata.get("feature_columns") or []
    feature_lines = "\n".join(f"  {field}: number;" for field in fields) or "  [key: string]: number;"
    code = f'''/** Generated tam TypeScript HTTP client for {model_name}. */
export interface {model_name.title().replace(" ", "")}Input {{
{feature_lines}
}}

export interface PredictionResult {{
  prediction: string | number;
  confidence?: number;
}}

export class TAMClient {{
  constructor(private readonly baseUrl = "http://127.0.0.1:8000") {{}}

  async predict(input: {model_name.title().replace(" ", "")}Input): Promise<PredictionResult> {{
    const response = await fetch(`${{this.baseUrl}}/models/{model_id}/predict`, {{
      method: "POST",
      headers: {{ "content-type": "application/json" }},
      body: JSON.stringify(input),
    }});
    if (!response.ok) throw new Error(`tam prediction failed: ${{response.status}}`);
    return response.json() as Promise<PredictionResult>;
  }}
}}
'''

    if output_path:
        output_path = Path(output_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        with open(output_path, "w") as f:
            f.write(code)

    return code


def _generate_example_input(metadata: dict) -> str:
    """Generate an example input dict from metadata."""
    label_map = metadata.get("label_map", {})
    target_col = metadata.get("target_column")

    example = {}
    for col in label_map:
        if col == target_col:
            continue
        example[col] = "example"

    if not example:
        example = {"feature_1": 1.0, "feature_2": 2.0}

    return json.dumps(example, indent=4)
