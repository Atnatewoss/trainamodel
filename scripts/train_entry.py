#!/usr/bin/env python3
"""Picks up a JSON training config from stdin and runs the Trainer.

Emits one final line `TAM_RESULT <json>` on stdout with the machine-readable
summary so callers (studio API / scripts) can parse it.
"""

import json
import sys

sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent.parent))

from src.dataset import Dataset
from src.trainer import Trainer


def main() -> int:
    cfg = json.load(sys.stdin)

    dataset = Dataset(
        source=cfg["data"],
        name=cfg.get("name"),
        target_column=cfg.get("target"),
    ).load()

    trainer = Trainer(
        dataset,
        epochs=int(cfg.get("epochs", 10)),
        batch_size=int(cfg.get("batch_size", 32)),
        lr=float(cfg.get("lr", 0.001)),
        optimizer=cfg.get("optimizer", "adam"),
        optimizer_kwargs=cfg.get("optimizer_kwargs") or {},
        val_split=float(cfg.get("val_split", 0.15)),
        test_split=float(cfg.get("test_split", 0.15)),
        task=cfg.get("task"),
        device=cfg.get("device", "auto"),
    )
    summary = trainer.train()
    print("\nTAM_RESULT " + json.dumps(summary))
    return 0


if __name__ == "__main__":
    sys.exit(main())