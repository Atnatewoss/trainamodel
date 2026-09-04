import json
import time
from pathlib import Path

import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset, random_split

from src.trainer.device import get_device, device_info
from src.trainer.models import TabularClassifier, TabularRegressor
from src.common.config import MODELS_DIR, ensure_dirs
from src.common.types import TaskType


class Trainer:
    def __init__(
        self,
        dataset,
        epochs: int = 10,
        batch_size: int = 32,
        lr: float = 0.001,
        device: str = "auto",
    ):
        self.dataset = dataset
        self.epochs = epochs
        self.batch_size = batch_size
        self.lr = lr
        self.device = get_device(device)
        self.model = None
        self.history = {"train_loss": [], "val_loss": [], "train_acc": [], "val_acc": []}

    def train(self) -> dict:
        ensure_dirs()
        print(f"Device: {device_info(self.device)}")
        print(f"Dataset: {self.dataset.metadata.name} ({self.dataset.metadata.num_rows} rows)")

        X, y = self._prepare_data()
        train_loader, val_loader = self._make_loaders(X, y)
        self._build_model(X.shape[1])
        self._fit(train_loader, val_loader)
        self._save()

        return self.history

    def _prepare_data(self) -> tuple[torch.Tensor, torch.Tensor]:
        data = self.dataset.data
        meta = self.dataset.metadata

        if meta.data_type.value == "tabular":
            return self._prepare_tabular(data, meta)
        raise ValueError(f"Training not yet supported for: {meta.data_type.value}")

    def _prepare_tabular(self, data: dict, meta) -> tuple[torch.Tensor, torch.Tensor]:
        import pandas as pd
        import numpy as np

        df = data["dataframe"].copy()

        target = meta.target_column
        if not target:
            str_cols = df.select_dtypes(include=["object"]).columns.tolist()
            if str_cols:
                target = str_cols[-1]
            else:
                target = df.columns[-1]

        y_raw = df[target].values
        X_raw = df.drop(columns=[target])

        X_raw = X_raw.select_dtypes(include=[np.number])

        X = torch.tensor(X_raw.values, dtype=torch.float32)
        y = torch.tensor(y_raw, dtype=torch.long if meta.task_type in (
            TaskType.CLASSIFICATION, TaskType.IMAGE_CLASSIFICATION,
            TaskType.TEXT_CLASSIFICATION, TaskType.AUDIO_CLASSIFICATION,
        ) else torch.float32)

        if y.dtype == torch.float32:
            y = y.unsqueeze(1)

        self._label_map = meta.label_map
        self._target_name = target
        self._num_features = X.shape[1]
        self._num_classes = len(torch.unique(y)) if y.dtype == torch.long else 0

        print(f"Features: {X.shape[1]} columns, Target: {target}")
        print(f"Split: train/val/test")

        return X, y

    def _make_loaders(self, X: torch.Tensor, y: torch.Tensor):
        n = len(X)
        n_test = int(n * 0.15)
        n_val = int(n * 0.15)
        n_train = n - n_val - n_test

        train_ds, val_ds, test_ds = random_split(
            TensorDataset(X, y), [n_train, n_val, n_test],
            generator=torch.Generator().manual_seed(42),
        )

        self._test_loader = DataLoader(test_ds, batch_size=self.batch_size, shuffle=False)

        train_loader = DataLoader(train_ds, batch_size=self.batch_size, shuffle=True)
        val_loader = DataLoader(val_ds, batch_size=self.batch_size, shuffle=False)

        print(f"  Train: {n_train}, Val: {n_val}, Test: {n_test}")
        return train_loader, val_loader

    def _build_model(self, input_dim: int):
        task = self.dataset.metadata.task_type

        if task in (TaskType.CLASSIFICATION, TaskType.IMAGE_CLASSIFICATION,
                     TaskType.TEXT_CLASSIFICATION, TaskType.AUDIO_CLASSIFICATION):
            self.model = TabularClassifier(input_dim, self._num_classes).to(self.device)
            self.criterion = nn.CrossEntropyLoss()
        else:
            self.model = TabularRegressor(input_dim).to(self.device)
            self.criterion = nn.MSELoss()

        self.optimizer = torch.optim.Adam(self.model.parameters(), lr=self.lr)

        params = sum(p.numel() for p in self.model.parameters())
        print(f"Model: {self.model.__class__.__name__} ({params:,} params)")

    def _fit(self, train_loader, val_loader):
        print(f"\nTraining for {self.epochs} epochs...\n")

        for epoch in range(1, self.epochs + 1):
            t0 = time.time()

            train_loss, train_acc = self._run_epoch(train_loader, train=True)
            val_loss, val_acc = self._run_epoch(val_loader, train=False)

            self.history["train_loss"].append(train_loss)
            self.history["val_loss"].append(val_loss)
            self.history["train_acc"].append(train_acc)
            self.history["val_acc"].append(val_acc)

            dt = time.time() - t0
            acc_str = f"acc={train_acc:.2%}/{val_acc:.2%}" if train_acc is not None else ""
            print(
                f"  epoch {epoch:3d}/{self.epochs} | "
                f"loss={train_loss:.4f}/{val_loss:.4f} | "
                f"{acc_str} | {dt:.1f}s"
            )

        test_loss, test_acc = self._run_epoch(self._test_loader, train=False)
        print(f"\nTest: loss={test_loss:.4f}", end="")
        if test_acc is not None:
            print(f", acc={test_acc:.2%}", end="")
        print()

    def _run_epoch(self, loader, train: bool) -> tuple[float, float | None]:
        self.model.train() if train else self.model.eval()

        total_loss = 0.0
        correct = 0
        total = 0
        is_classification = self.criterion.__class__.__name__ == "CrossEntropyLoss"

        with torch.set_grad_enabled(train):
            for X_batch, y_batch in loader:
                X_batch = X_batch.to(self.device)
                y_batch = y_batch.to(self.device).squeeze()

                output = self.model(X_batch)
                loss = self.criterion(output, y_batch)

                if train:
                    self.optimizer.zero_grad()
                    loss.backward()
                    self.optimizer.step()

                total_loss += loss.item() * len(X_batch)

                if is_classification:
                    pred = output.argmax(dim=1)
                    correct += (pred == y_batch).sum().item()
                    total += len(y_batch)

        avg_loss = total_loss / len(loader.dataset)
        accuracy = correct / total if total > 0 else None
        return avg_loss, accuracy

    def _save(self):
        model_dir = MODELS_DIR / self.dataset.metadata.id
        model_dir.mkdir(parents=True, exist_ok=True)

        torch.save(self.model.state_dict(), model_dir / "model.pt")

        meta = {
            "dataset_id": self.dataset.metadata.id,
            "dataset_name": self.dataset.metadata.name,
            "task_type": self.dataset.metadata.task_type.value,
            "model_class": self.model.__class__.__name__,
            "num_features": self._num_features,
            "num_classes": self._num_classes,
            "target_column": self._target_name,
            "label_map": self._label_map,
            "epochs": self.epochs,
            "batch_size": self.batch_size,
            "lr": self.lr,
            "device": str(self.device),
            "history": self.history,
        }

        with open(model_dir / "metadata.json", "w") as f:
            json.dump(meta, f, indent=2)

        print(f"Saved to: {model_dir}")
