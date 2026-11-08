"""TAM CLI — Developer interface for trainamodel."""

import sys
import subprocess
import signal
from pathlib import Path


def main():
    if len(sys.argv) < 2:
        print_usage()
        return

    command = sys.argv[1]

    if command == "train":
        from cli.commands.train import run as cmd_train
        cmd_train()
    elif command == "predict":
        cmd_predict()
    elif command == "client":
        cmd_client()
    elif command == "studio":
        cmd_studio()
    elif command == "server":
        cmd_server()
    elif command == "datasets":
        cmd_datasets()
    elif command == "models":
        cmd_models()
    elif command in ("--help", "-h"):
        print_usage()
    elif command in ("--version", "-v"):
        print("tam 0.1.0")
    else:
        print(f"Unknown command: {command}")
        print_usage()
        sys.exit(1)


def print_usage():
    print("""tam - Train a Model

Usage:
  tam <command> [options]

Commands:
  train       Train a model on a dataset
  predict     Run inference on a trained model
  client      Generate a client library
  studio      Start the Studio dashboard
  server      Start the API server
  datasets    List or manage datasets
  models      List or manage models

Run 'tam <command> --help' for more information on a command.""")


def cmd_train():
    """Train a model on a dataset."""
    import argparse

    parser = argparse.ArgumentParser(description="Train a model")
    parser.add_argument("--data", required=True, help="Dataset path or ID")
    parser.add_argument("--task", help="Task type (classification, regression)")
    parser.add_argument("--epochs", type=int, default=10, help="Number of epochs")
    parser.add_argument("--batch-size", type=int, default=32, help="Batch size")
    parser.add_argument("--lr", type=float, default=0.001, help="Learning rate")
    parser.add_argument("--optimizer", default="adam", help="Optimizer")
    parser.add_argument("--device", default="auto", help="Device (auto, cpu, cuda, mps)")
    parser.add_argument("--target", help="Target column name")

    args, _ = parser.parse_known_args(sys.argv[2:])

    from src.services import TrainingService

    print(f"Loading dataset from {args.data}...")
    svc = TrainingService()

    source = args.data
    # If it looks like an ID (no path separator, no extension), resolve from datasets
    p = Path(args.data)
    if not p.exists() and "/" not in args.data and "." not in args.data:
        source = svc._resolve_dataset_source(args.data)

    result = svc.start(
        dataset_id=args.data,
        source=source,
        task=args.task,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        optimizer=args.optimizer,
        device=args.device,
        target=args.target,
    )

    print(f"\nTraining complete!")
    print(f"Model saved to: {result.get('model_dir', '~/.tam/models/')}")


def cmd_predict():
    """Run inference on a trained model."""
    import argparse
    import csv
    import json
    import sys

    parser = argparse.ArgumentParser(description="Run inference on a trained model")
    parser.add_argument("--model", required=True, help="Model ID (from 'tam models list')")
    input_group = parser.add_mutually_exclusive_group(required=True)
    input_group.add_argument("--input", help="Input as a JSON object string")
    input_group.add_argument("--file", help="Path to a JSON array or CSV file for batch prediction")
    parser.add_argument("--output", help="Write results to this file (default: stdout)")
    parser.add_argument("--format", choices=["json", "table"], default="json", help="Output format")

    args, _ = parser.parse_known_args(sys.argv[2:])

    # --- input parsing (CLI concern) ---
    if args.input is not None:
        try:
            inputs = json.loads(args.input)
        except json.JSONDecodeError as exc:
            print(f"Error: --input is not valid JSON: {exc}", file=sys.stderr)
            sys.exit(1)
        if not isinstance(inputs, dict):
            print("Error: --input must be a JSON object, not an array", file=sys.stderr)
            sys.exit(1)
    else:
        file_path = Path(args.file)
        if not file_path.exists():
            print(f"Error: file not found: {args.file}", file=sys.stderr)
            sys.exit(1)
        if file_path.suffix.lower() == ".csv":
            with open(file_path, newline="") as fh:
                inputs = list(csv.DictReader(fh))
            # CSV values are all strings - coerce numeric-looking ones to float
            coerced = []
            for row in inputs:
                coerced_row = {}
                for k, v in row.items():
                    try:
                        coerced_row[k] = float(v)
                    except (ValueError, TypeError):
                        coerced_row[k] = v
                coerced.append(coerced_row)
            inputs = coerced
        else:
            try:
                with open(file_path) as fh:
                    inputs = json.load(fh)
            except json.JSONDecodeError as exc:
                print(f"Error: {args.file} is not valid JSON: {exc}", file=sys.stderr)
                sys.exit(1)
            if not isinstance(inputs, (dict, list)):
                print("Error: JSON file must contain an object or array of objects", file=sys.stderr)
                sys.exit(1)

    # --- prediction (service concern) ---
    from src.services import ModelService
    from src.services.model import ModelNotFoundError

    svc = ModelService()
    try:
        results = svc.predict(args.model, inputs)
    except ModelNotFoundError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        sys.exit(1)

    # --- output formatting (CLI concern) ---
    if args.format == "table":
        rows = results if isinstance(results, list) else [results]
        if rows:
            headers = list(rows[0].keys())
            col_w = {h: max(len(h), max(len(str(r.get(h, ""))) for r in rows)) for h in headers}
            header_line = "  ".join(h.ljust(col_w[h]) for h in headers)
            sep_line = "  ".join("-" * col_w[h] for h in headers)
            output_lines = [header_line, sep_line]
            for row in rows:
                output_lines.append("  ".join(str(row.get(h, "")).ljust(col_w[h]) for h in headers))
            output_text = "\n".join(output_lines)
        else:
            output_text = "(no results)"
    else:
        output_text = json.dumps(results, indent=2)

    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(output_text)
        print(f"Results written to: {args.output}")
    else:
        print(output_text)


def cmd_client():
    """Generate a client library."""
    import argparse

    parser = argparse.ArgumentParser(description="Generate a client library")
    parser.add_argument("--model", required=True, help="Model ID or path")
    parser.add_argument("--lang", choices=["python", "typescript"], default="python", help="Language")
    parser.add_argument("--output", help="Output file path")

    args, _ = parser.parse_known_args(sys.argv[2:])

    from src.services import ModelService

    # Resolve model directory: if it looks like an ID, resolve via service
    model_path = Path(args.model)
    if not model_path.exists() and "/" not in args.model and "." not in args.model:
        # Model metadata stores the dataset source, not the model directory.
        # A model ID always resolves inside tam's local model storage.
        from src.common.config import MODELS_DIR

        model_dir = MODELS_DIR / args.model
        if not model_dir.exists():
            ModelService().get(args.model)
    else:
        model_dir = model_path

    from src.client.generator import generate_python_client, generate_typescript_client

    if args.lang == "python":
        code = generate_python_client(model_dir, args.output)
    else:
        code = generate_typescript_client(model_dir, args.output)

    if not args.output:
        print(code)
    else:
        print(f"Client generated: {args.output}")


def cmd_studio():
    """Start the Studio dashboard."""
    import argparse

    parser = argparse.ArgumentParser(description="Start Studio")
    parser.add_argument("--port", type=int, default=3000, help="Studio port")
    parser.add_argument("--api-port", type=int, default=8000, help="API server port")
    parser.add_argument("--no-api", action="store_true", help="Don't start API server")

    args, _ = parser.parse_known_args(sys.argv[2:])

    project_root = Path(__file__).parent.parent.parent
    studio_dir = project_root / "studio"

    api_process = None
    if not args.no_api:
        print(f"Starting API server on port {args.api_port}...")
        api_process = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "src.trainamodel.server.app:app",
             "--host", "127.0.0.1", "--port", str(args.api_port)],
            cwd=str(project_root),
        )

    print(f"Starting Studio on port {args.port}...")
    studio_process = subprocess.Popen(
        ["npm", "run", "dev", "--", "-p", str(args.port)],
        cwd=str(studio_dir),
    )

    def cleanup(sig=None, frame=None):
        print("\nShutting down...")
        if api_process:
            api_process.terminate()
        studio_process.terminate()
        sys.exit(0)

    signal.signal(signal.SIGINT, cleanup)
    signal.signal(signal.SIGTERM, cleanup)

    print(f"\nStudio: http://localhost:{args.port}")
    if not args.no_api:
        print(f"API:    http://localhost:{args.api_port}")
    print("Press Ctrl+C to stop\n")

    studio_process.wait()


def cmd_server():
    """Start the API server."""
    import argparse

    parser = argparse.ArgumentParser(description="Start API server")
    parser.add_argument("--host", default="127.0.0.1", help="Host")
    parser.add_argument("--port", type=int, default=8000, help="Port")

    args, _ = parser.parse_known_args(sys.argv[2:])

    print(f"Starting API server on {args.host}:{args.port}...")
    subprocess.run(
        [sys.executable, "-m", "uvicorn", "src.trainamodel.server.app:app",
         "--host", args.host, "--port", str(args.port)],
    )


def cmd_datasets():
    """List or manage datasets."""
    import argparse

    parser = argparse.ArgumentParser(description="Manage datasets")
    parser.add_argument("action", nargs="?", default="list", choices=["list", "info", "delete"])
    parser.add_argument("dataset_id", nargs="?", help="Dataset ID")

    args, _ = parser.parse_known_args(sys.argv[2:])

    from src.services import DatasetService
    from src.services.dataset import DatasetNotFoundError

    svc = DatasetService()

    try:
        if args.action == "list":
            datasets = svc.list()
            if not datasets:
                print("No datasets found.")
                return
            for ds in datasets:
                print(f"  {ds['id']:30s} {ds['name']:30s} {ds.get('num_rows', '?')} rows")

        elif args.action == "info":
            if not args.dataset_id:
                print("Error: dataset_id required")
                sys.exit(1)
            import json
            meta = svc.get(args.dataset_id)
            print(json.dumps(meta, indent=2))

        elif args.action == "delete":
            if not args.dataset_id:
                print("Error: dataset_id required")
                sys.exit(1)
            svc.delete(args.dataset_id)
            print(f"Deleted: {args.dataset_id}")

    except DatasetNotFoundError as e:
        print(f"Error: {e}")
        sys.exit(1)


def cmd_models():
    """List or manage models."""
    import argparse

    parser = argparse.ArgumentParser(description="Manage models")
    parser.add_argument("action", nargs="?", default="list", choices=["list", "info", "delete"])
    parser.add_argument("model_id", nargs="?", help="Model ID")

    args, _ = parser.parse_known_args(sys.argv[2:])

    from src.services import ModelService
    from src.services.model import ModelNotFoundError

    svc = ModelService()

    try:
        if args.action == "list":
            models = svc.list()
            if not models:
                print("No models found.")
                return
            for m in models:
                print(f"  {m['id']:30s} {m.get('task_type', '?'):15s} {m.get('optimizer', '?')}")

        elif args.action == "info":
            if not args.model_id:
                print("Error: model_id required")
                sys.exit(1)
            import json
            meta = svc.get(args.model_id)
            print(json.dumps(meta, indent=2))

        elif args.action == "delete":
            if not args.model_id:
                print("Error: model_id required")
                sys.exit(1)
            svc.delete(args.model_id)
            print(f"Deleted: {args.model_id}")

    except ModelNotFoundError as e:
        print(f"Error: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
