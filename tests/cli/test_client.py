import importlib
from pathlib import Path

import torch

cli_main = importlib.import_module("cli.main")
from src.common.config import MODELS_DIR
from src.client.base import TAMModel


def test_client_resolves_model_id_to_model_directory(monkeypatch, tmp_path):
    model_id = "client-resolution-test"
    model_dir = MODELS_DIR / model_id
    model_dir.mkdir(parents=True, exist_ok=True)
    (model_dir / "metadata.json").write_text('{"dataset_name": "sample"}')
    output = tmp_path / "client.py"
    captured: dict[str, Path] = {}

    def generate(model_path, output_path):
        captured["model_path"] = Path(model_path)
        Path(output_path).write_text("# generated\n")
        return "# generated\n"

    monkeypatch.setattr("src.client.generator.generate_python_client", generate)
    monkeypatch.setattr("sys.argv", ["tam", "client", "--model", model_id, "--output", str(output)])

    cli_main.cmd_client()

    assert captured["model_path"] == model_dir
    assert output.read_text() == "# generated\n"


def test_typescript_client_is_http_client(monkeypatch, tmp_path):
    model_id = "typescript-client-test"
    model_dir = MODELS_DIR / model_id
    model_dir.mkdir(parents=True, exist_ok=True)
    (model_dir / "metadata.json").write_text('{"dataset_name": "sample_model"}')
    output = tmp_path / "client.ts"
    monkeypatch.setattr("sys.argv", ["tam", "client", "--model", model_id, "--lang", "typescript", "--output", str(output)])

    cli_main.cmd_client()

    code = output.read_text()
    assert 'http://127.0.0.1:8000' in code
    assert f'/models/${{this.modelId}}/predict' in code
    assert 'new TamModelClient("typescript-client-test", "https://your-tam-api.example.com")' in code


def test_python_client_has_no_unrendered_template_syntax(monkeypatch, tmp_path):
    model_id = "python-client-test"
    model_dir = MODELS_DIR / model_id
    model_dir.mkdir(parents=True, exist_ok=True)
    (model_dir / "metadata.json").write_text('{"dataset_name": "sample", "num_features": 3}')
    output = tmp_path / "client.py"
    monkeypatch.setattr("sys.argv", ["tam", "client", "--model", model_id, "--output", str(output)])

    cli_main.cmd_client()

    code = output.read_text()
    assert "{%" not in code
    assert '"feature_3": 3.0' in code
    compile(code, str(output), "exec")


def test_client_decodes_flat_target_label_map():
    client = TAMModel("unused")
    client._metadata = {
        "task_type": "classification",
        "target_column": "fruit",
        "label_map": {"apple": 0, "banana": 1},
    }

    result = client._process_output(torch.tensor([[0.1, 0.9]]))

    assert result["prediction"] == "banana"
