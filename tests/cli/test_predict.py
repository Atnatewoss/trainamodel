"""CLI tests for 'tam predict'.

These tests exercise argument parsing, input validation, output formatting,
and error handling in cmd_predict. Prediction logic itself is covered by
tests/services/test_model_service.py::TestModelServicePredict.
"""

import json
import sys
import textwrap
from io import StringIO
from pathlib import Path
from unittest.mock import patch, MagicMock

import pytest

# Ensure project root is on the path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from cli.main import cmd_predict
from src.services.model import ModelNotFoundError


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _run_predict(argv: list[str], mock_result=None, side_effect=None):
    """Run cmd_predict with the given sys.argv args and a mocked ModelService."""
    with patch("sys.argv", ["tam", "predict"] + argv):
        with patch("src.services.ModelService") as MockSvc:
            instance = MockSvc.return_value
            if side_effect is not None:
                instance.predict.side_effect = side_effect
            else:
                instance.predict.return_value = mock_result
            captured = StringIO()
            with patch("sys.stdout", captured):
                cmd_predict()
            return captured.getvalue(), instance.predict


# ---------------------------------------------------------------------------
# Argument parsing
# ---------------------------------------------------------------------------

class TestPredictArgParsing:
    def test_input_and_file_are_mutually_exclusive(self, tmp_path):
        json_file = tmp_path / "batch.json"
        json_file.write_text('[{"x": 1}]')
        with patch("sys.argv", [
            "tam", "predict",
            "--model", "abc123",
            "--input", '{"x": 1}',
            "--file", str(json_file),
        ]):
            with pytest.raises(SystemExit) as exc_info:
                cmd_predict()
        assert exc_info.value.code != 0

    def test_model_is_required(self):
        with patch("sys.argv", ["tam", "predict", "--input", '{"x": 1}']):
            with pytest.raises(SystemExit) as exc_info:
                cmd_predict()
        assert exc_info.value.code != 0

    def test_input_or_file_is_required(self):
        with patch("sys.argv", ["tam", "predict", "--model", "abc123"]):
            with pytest.raises(SystemExit) as exc_info:
                cmd_predict()
        assert exc_info.value.code != 0


# ---------------------------------------------------------------------------
# Input parsing
# ---------------------------------------------------------------------------

class TestPredictInputParsing:
    def test_invalid_json_string_exits_cleanly(self):
        with patch("sys.argv", [
            "tam", "predict", "--model", "abc123", "--input", "not-json"
        ]):
            with pytest.raises(SystemExit) as exc_info:
                cmd_predict()
        assert exc_info.value.code == 1

    def test_input_array_is_rejected(self):
        with patch("sys.argv", [
            "tam", "predict", "--model", "abc123", "--input", '[{"x": 1}]'
        ]):
            captured_err = StringIO()
            with patch("sys.stderr", captured_err):
                with pytest.raises(SystemExit) as exc_info:
                    cmd_predict()
        assert exc_info.value.code == 1
        assert "object" in captured_err.getvalue()

    def test_missing_file_exits_cleanly(self):
        with patch("sys.argv", [
            "tam", "predict", "--model", "abc123", "--file", "/nonexistent/path.json"
        ]):
            captured_err = StringIO()
            with patch("sys.stderr", captured_err):
                with pytest.raises(SystemExit) as exc_info:
                    cmd_predict()
        assert exc_info.value.code == 1
        assert "not found" in captured_err.getvalue()

    def test_invalid_json_file_exits_cleanly(self, tmp_path):
        bad = tmp_path / "bad.json"
        bad.write_text("not-json")
        with patch("sys.argv", [
            "tam", "predict", "--model", "abc123", "--file", str(bad)
        ]):
            captured_err = StringIO()
            with patch("sys.stderr", captured_err):
                with pytest.raises(SystemExit) as exc_info:
                    cmd_predict()
        assert exc_info.value.code == 1

    def test_csv_file_is_coerced_to_float(self, tmp_path):
        csv_file = tmp_path / "batch.csv"
        csv_file.write_text("sqft,bedrooms\n2000,3\n1500,2\n")
        result = [{"prediction": 400000.0}, {"prediction": 300000.0}]

        with patch("sys.argv", [
            "tam", "predict", "--model", "abc123", "--file", str(csv_file)
        ]):
            with patch("src.services.ModelService") as MockSvc:
                instance = MockSvc.return_value
                instance.predict.return_value = result
                captured = StringIO()
                with patch("sys.stdout", captured):
                    cmd_predict()
                # Verify the CSV values were coerced to float, not strings
                call_inputs = instance.predict.call_args[0][1]
                assert call_inputs[0]["sqft"] == 2000.0
                assert call_inputs[0]["bedrooms"] == 3.0

    def test_json_file_batch(self, tmp_path):
        json_file = tmp_path / "batch.json"
        batch = [{"x": 1.0}, {"x": 2.0}]
        json_file.write_text(json.dumps(batch))
        result = [{"prediction": 10.0}, {"prediction": 20.0}]

        output, predict_fn = _run_predict(
            ["--model", "abc123", "--file", str(json_file)],
            mock_result=result,
        )
        call_inputs = predict_fn.call_args[0][1]
        assert isinstance(call_inputs, list)
        assert len(call_inputs) == 2


# ---------------------------------------------------------------------------
# Output formatting
# ---------------------------------------------------------------------------

class TestPredictOutputFormatting:
    def test_default_format_is_json(self):
        result = {"prediction": 412500.25}
        output, _ = _run_predict(
            ["--model", "abc123", "--input", '{"sqft": 2000}'],
            mock_result=result,
        )
        parsed = json.loads(output)
        assert parsed == result

    def test_table_format_single(self):
        result = {"prediction": 412500.25}
        output, _ = _run_predict(
            ["--model", "abc123", "--input", '{"sqft": 2000}', "--format", "table"],
            mock_result=result,
        )
        assert "prediction" in output
        assert "412500.25" in output

    def test_table_format_classification(self):
        result = {"prediction": "apple", "confidence": 0.94}
        output, _ = _run_predict(
            ["--model", "abc123", "--input", '{"weight": 150}', "--format", "table"],
            mock_result=result,
        )
        assert "prediction" in output
        assert "confidence" in output
        assert "apple" in output

    def test_batch_json_output(self):
        results = [{"prediction": 1.0}, {"prediction": 2.0}]
        output, _ = _run_predict(
            ["--model", "abc123", "--input", '{"x": 1}'],
            mock_result=results,
        )
        parsed = json.loads(output)
        assert isinstance(parsed, list)
        assert len(parsed) == 2

    def test_output_file_is_written(self, tmp_path):
        out_file = tmp_path / "results.json"
        result = {"prediction": 99.9}

        with patch("sys.argv", [
            "tam", "predict",
            "--model", "abc123",
            "--input", '{"x": 1}',
            "--output", str(out_file),
        ]):
            with patch("src.services.ModelService") as MockSvc:
                MockSvc.return_value.predict.return_value = result
                captured = StringIO()
                with patch("sys.stdout", captured):
                    cmd_predict()

        assert out_file.exists()
        parsed = json.loads(out_file.read_text())
        assert parsed == result
        # stdout should confirm the write, not the result
        assert "written" in captured.getvalue()


# ---------------------------------------------------------------------------
# Error handling
# ---------------------------------------------------------------------------

class TestPredictErrors:
    def test_unknown_model_exits_cleanly(self):
        with patch("sys.argv", [
            "tam", "predict", "--model", "badid", "--input", '{"x": 1}'
        ]):
            with patch("src.services.ModelService") as MockSvc:
                MockSvc.return_value.predict.side_effect = ModelNotFoundError("Model not found: badid")
                captured_err = StringIO()
                with patch("sys.stderr", captured_err):
                    with pytest.raises(SystemExit) as exc_info:
                        cmd_predict()
        assert exc_info.value.code == 1
        assert "Model not found" in captured_err.getvalue()
