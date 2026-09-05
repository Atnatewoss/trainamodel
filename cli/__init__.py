"""TAM command-line interface.

Usage:
    tam train --data <path> [--optimizer adam|sgd|adamw|...] [--splits ...]
    tam studio
"""

import argparse
import sys
from pathlib import Path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="tam",
        description="TAM: Train a Model on your dataset.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    from src.trainer.optimizers import available_optimizers

    train = sub.add_parser("train", help="Train a model on a dataset")
    train.add_argument("--data", required=True, help="Path or URL to the dataset")
    train.add_argument("--name", help="Optional dataset name")
    train.add_argument("--target", help="Target column (auto-detect if omitted)")
    train.add_argument("--task", choices=["auto", "classification", "regression", "image_classification", "audio_classification"], default="auto")
    train.add_argument("--epochs", type=int, default=10)
    train.add_argument("--batch-size", type=int, default=32)
    train.add_argument("--lr", type=float, default=0.001)
    train.add_argument("--optimizer", default="adam", help=f"Optimizer: {', '.join(available_optimizers())} (default: adam)")
    train.add_argument("--optimizer-kwargs", default="", help='Extra optimizer kwargs as JSON, e.g. \'{"momentum": 0.9, "weight_decay": 0.001}\'')
    train.add_argument("--val-split", type=float, default=0.15, help="Validation fraction (default: 0.15)")
    train.add_argument("--test-split", type=float, default=0.15, help="Test fraction (default: 0.15)")
    train.add_argument("--device", default="auto", help="Device: auto, cpu, cuda, mps")
    train.set_defaults(handler=run_train)

    sub.add_parser("studio", help="Launch the studio dashboard").set_defaults(handler=run_studio)

    args = parser.parse_args(argv)
    return args.handler(args)


def run_train(args) -> int:
    import json

    from src.dataset import Dataset
    from src.trainer import Trainer

    print(f"Loading dataset: {args.data}")
    dataset = Dataset(
        source=args.data,
        name=args.name,
        target_column=args.target,
    ).load()

    if args.task != "auto":
        from src.common.types import TaskType

        task_map = {
            "classification": TaskType.CLASSIFICATION,
            "regression": TaskType.REGRESSION,
            "image_classification": TaskType.IMAGE_CLASSIFICATION,
            "audio_classification": TaskType.AUDIO_CLASSIFICATION,
        }
        dataset._metadata.task_type = task_map[args.task]

    kwargs = json.loads(args.optimizer_kwargs) if args.optimizer_kwargs else {}
    print(f"Using optimizer: {args.optimizer}")

    trainer = Trainer(
        dataset,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        optimizer=args.optimizer,
        optimizer_kwargs=kwargs,
        val_split=args.val_split,
        test_split=args.test_split,
        device=args.device,
    )
    summary = trainer.train()

    print(f"\nDone. Split: {summary['split']}")
    print(f"Model + metadata saved to: {summary['model_path']}")
    return 0


def run_studio(args) -> int:
    import subprocess

    studio_dir = Path(__file__).resolve().parent.parent / "studio"
    return subprocess.call(["npm", "run", "dev"], cwd=studio_dir)


if __name__ == "__main__":
    sys.exit(main())