#!/usr/bin/env python3
"""Smoke tests for the Trainer wrapper."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from src.dataset import Dataset
from src.trainer import Trainer


def _dataset(csv_name: str):
    path = Path(__file__).resolve().parent.parent.parent / "datasets" / csv_name
    return Dataset(str(path)).load()


def test_classification_smoke():
    ds = _dataset("fruits.csv")
    summary = Trainer(ds, epochs=3, batch_size=32, device="cpu").train()

    assert summary["split"]["train"] > 0
    assert summary["split"]["total"] == ds.metadata.num_rows
    assert summary["split"]["train"] + summary["split"]["val"] + summary["split"]["test"] == summary["split"]["total"]
    assert summary["optimizer"] == "adam"
    assert "accuracy" in summary["test"]
    assert 0.0 <= summary["test"]["accuracy"] <= 1.0
    assert summary["model_path"].endswith(ds.metadata.id)


def test_optimizer_choice():
    ds = _dataset("fruits.csv")
    summary = Trainer(ds, epochs=2, optimizer="sgd", optimizer_kwargs={"momentum": 0.9}, device="cpu").train()
    assert summary["optimizer"] == "sgd"


def test_custom_split():
    ds = _dataset("fruits.csv")
    summary = Trainer(ds, epochs=2, val_split=0.1, test_split=0.2, device="cpu").train()
    s = summary["split"]
    assert s["val_fraction"] == 0.1
    assert s["test_fraction"] == 0.2
    assert abs(s["test"] / s["total"] - 0.2) < 0.01
    assert abs(s["val"] / s["total"] - 0.1) < 0.01


def test_regression_smoke():
    ds = _dataset("houses.csv")
    summary = Trainer(ds, epochs=3, optimizer="adamw", device="cpu").train()
    assert "mse" in summary["test"]
    assert summary["test"]["mse"] >= 0


def test_invalid_split_raises():
    ds = _dataset("fruits.csv")
    try:
        Trainer(ds, val_split=0.6, test_split=0.6).train()
    except ValueError as e:
        assert "split" in str(e)
    else:
        raise AssertionError("Expected ValueError")


def test_metadata_on_disk():
    import json

    from src.common.config import MODELS_DIR

    ds = _dataset("fruits.csv")
    Trainer(ds, epochs=2, device="cpu").train()
    meta_path = MODELS_DIR / ds.metadata.id / "metadata.json"
    assert meta_path.exists()
    meta = json.loads(meta_path.read_text())
    assert meta["optimizer"] == "adam"
    assert "split" in meta
    assert meta["label_map"]


def test_classification_split_is_stratified():
    ds = _dataset("fruits.csv")
    trainer = Trainer(ds, epochs=1, val_split=0.2, test_split=0.2, device="cpu")
    trainer.train()

    test_ds = trainer._test_loader.dataset
    labels = test_ds.dataset.tensors[1][test_ds.indices]
    assert set(labels.tolist()) == set(range(trainer._num_classes))


def test_hyperparameters_drive_the_training_run():
    ds = _dataset("fruits.csv")
    trainer = Trainer(
        ds,
        epochs=2,
        batch_size=17,
        lr=0.02,
        optimizer="sgd",
        optimizer_kwargs={"momentum": 0.8, "weight_decay": 0.03},
        val_split=0.1,
        test_split=0.2,
        device="cpu",
    )

    trainer.train()

    assert len(trainer.history["train_loss"]) == 2
    assert trainer._test_loader.batch_size == 17
    assert trainer.optimizer.param_groups[0]["lr"] == 0.02
    assert trainer.optimizer.param_groups[0]["momentum"] == 0.8
    assert trainer.optimizer.param_groups[0]["weight_decay"] == 0.03
    assert trainer.split["val_fraction"] == 0.1
    assert trainer.split["test_fraction"] == 0.2


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for fn in fns:
        fn()
        print(f"ok - {fn.__name__}")
    print(f"\n{len(fns)} trainer tests passed")
