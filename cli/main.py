"""TAM CLI - Developer interface for trainamodel."""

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
        cmd_train()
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
    elif command == "--help" or command == "-h":
        print_usage()
    elif command == "--version" or command == "-v":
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

    from src.dataset import Dataset
    from src.trainer import Trainer

    print(f"Loading dataset from {args.data}...")
    dataset = Dataset(args.data, target_column=args.target)
    dataset.load()

    print(f"Training {args.task or 'auto-detected'} model...")
    trainer = Trainer(
        dataset=dataset,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        optimizer=args.optimizer,
        device=args.device,
        task=args.task,
    )
    result = trainer.train()

    print(f"\nTraining complete!")
    print(f"Model saved to: {result.get('model_dir', '~/.tam/models/')}")


def cmd_client():
    """Generate a client library."""
    import argparse

    parser = argparse.ArgumentParser(description="Generate a client library")
    parser.add_argument("--model", required=True, help="Model ID or path")
    parser.add_argument("--lang", choices=["python", "typescript"], default="python", help="Language")
    parser.add_argument("--output", help="Output file path")

    args, _ = parser.parse_known_args(sys.argv[2:])

    from src.client.generator import generate_python_client, generate_typescript_client

    model_dir = args.model
    if not Path(model_dir).is_absolute():
        model_dir = str(Path.home() / ".tam" / "models" / model_dir)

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

    if args.action == "list":
        import json
        tam_dir = Path.home() / ".tam" / "datasets"
        if not tam_dir.exists():
            print("No datasets found.")
            return

        for d in tam_dir.iterdir():
            if not d.is_dir():
                continue
            meta_path = d / "metadata.json"
            if meta_path.exists():
                meta = json.loads(meta_path.read_text())
                print(f"  {meta.get('id', d.name):30s} {meta.get('name', 'Unknown'):30s} {meta.get('num_rows', '?')} rows")

    elif args.action == "info":
        if not args.dataset_id:
            print("Error: dataset_id required")
            return
        import json
        meta_path = Path.home() / ".tam" / "datasets" / args.dataset_id / "metadata.json"
        if not meta_path.exists():
            print(f"Dataset not found: {args.dataset_id}")
            return
        meta = json.loads(meta_path.read_text())
        print(json.dumps(meta, indent=2))

    elif args.action == "delete":
        if not args.dataset_id:
            print("Error: dataset_id required")
            return
        import shutil
        dataset_dir = Path.home() / ".tam" / "datasets" / args.dataset_id
        if not dataset_dir.exists():
            print(f"Dataset not found: {args.dataset_id}")
            return
        shutil.rmtree(dataset_dir)
        print(f"Deleted: {args.dataset_id}")


def cmd_models():
    """List or manage models."""
    import argparse

    parser = argparse.ArgumentParser(description="Manage models")
    parser.add_argument("action", nargs="?", default="list", choices=["list", "info", "delete"])
    parser.add_argument("model_id", nargs="?", help="Model ID")

    args, _ = parser.parse_known_args(sys.argv[2:])

    if args.action == "list":
        import json
        tam_dir = Path.home() / ".tam" / "models"
        if not tam_dir.exists():
            print("No models found.")
            return

        for d in tam_dir.iterdir():
            if not d.is_dir():
                continue
            meta_path = d / "metadata.json"
            if meta_path.exists():
                meta = json.loads(meta_path.read_text())
                print(f"  {d.name:30s} {meta.get('task_type', '?'):15s} {meta.get('optimizer', '?')}")

    elif args.action == "info":
        if not args.model_id:
            print("Error: model_id required")
            return
        import json
        meta_path = Path.home() / ".tam" / "models" / args.model_id / "metadata.json"
        if not meta_path.exists():
            print(f"Model not found: {args.model_id}")
            return
        meta = json.loads(meta_path.read_text())
        print(json.dumps(meta, indent=2))

    elif args.action == "delete":
        if not args.model_id:
            print("Error: model_id required")
            return
        import shutil
        model_dir = Path.home() / ".tam" / "models" / args.model_id
        if not model_dir.exists():
            print(f"Model not found: {args.model_id}")
            return
        shutil.rmtree(model_dir)
        print(f"Deleted: {args.model_id}")


if __name__ == "__main__":
    main()
