"""Train command."""
import sys
from pathlib import Path

def run():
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


