import json
import time
from pathlib import Path

import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset, random_split

from src.trainer.device import get_device, device_info
from src.trainer.models import ImageClassifier, TabularClassifier, TabularRegressor
from src.trainer.optimizers import build_optimizer, available_optimizers
from src.trainer.plotting import plot_history, PLOT_FILENAME
from src.common.config import MODELS_DIR, ensure_dirs
from src.common.types import TaskType

CLASSIFICATION_TASKS = {
    TaskType.CLASSIFICATION,
    TaskType.IMAGE_CLASSIFICATION,
    TaskType.TEXT_CLASSIFICATION,
    TaskType.AUDIO_CLASSIFICATION,
}


class Trainer:
    def __init__(
        self,
        dataset,
        epochs: int = 10,
        batch_size: int = 32,
        lr: float = 0.001,
        optimizer: str = "adam",
        optimizer_kwargs: dict = None,
        val_split: float = 0.15,
        test_split: float = 0.15,
        task: str | None = None,
        device: str = "auto",
    ):
        self.dataset = dataset
        self.epochs = epochs
        self.batch_size = batch_size
        self.lr = lr
        self.optimizer_name = optimizer
        self.optimizer_kwargs = dict(optimizer_kwargs or {})
        self.val_split = float(val_split)
        self.test_split = float(test_split)
        self.task_override = task.lower() if task else None
        self.device = get_device(device)
        self.model = None
        self.history = {"train_loss": [], "val_loss": [], "train_acc": [], "val_acc": []}
        self.split = {}
        self._test_metrics = {}
        self.log_lines: list[str] = []

    def _log(self, message: str = "") -> None:
        """Record a training log line and mirror it to stdout."""
        self.log_lines.append(message)
        print(message)

    def train(self) -> dict:
        ensure_dirs()

        if not (0.0 <= self.val_split and 0.0 <= self.test_split and self.val_split + self.test_split < 1.0):
            raise ValueError(
                f"Invalid split: val_split={self.val_split}, test_split={self.test_split}. "
                "Both must be >= 0 and their sum must be < 1."
            )

        self._model_dir = MODELS_DIR / self.dataset.metadata.id
        self._model_dir.mkdir(parents=True, exist_ok=True)

        self._log(f"Device: {device_info(self.device)}")
        self._log(f"Dataset: {self.dataset.metadata.name} ({self.dataset.metadata.num_rows} rows)")

        X, y = self._prepare_data()
        train_loader, val_loader = self._make_loaders(X, y)
        self._build_model(X.shape[1] if X.ndim == 2 else None)
        self._fit(train_loader, val_loader)
        self._plot_curves()
        self._save()

        return {
            "history": self.history,
            "split": self.split,
            "optimizer": self.optimizer_name,
            "test": self._test_metrics,
            "model_path": str(self._model_dir),
            "plot_path": str(self._model_dir / PLOT_FILENAME),
            "logs": "\n".join(self.log_lines),
        }

    def _prepare_data(self) -> tuple[torch.Tensor, torch.Tensor]:
        data = self.dataset.data
        meta = self.dataset.metadata

        if meta.data_type.value == "tabular":
            return self._prepare_tabular(data, meta)
        if meta.data_type.value == "image":
            return self._prepare_images(data, meta)
        raise ValueError(f"Training not yet supported for: {meta.data_type.value}")

    def _prepare_images(self, data: dict, meta) -> tuple[torch.Tensor, torch.Tensor]:
        """Load labelled images into a deterministic, dependency-light tensor batch."""
        from PIL import Image
        import numpy as np

        files = data.get("files", [])
        labels = data.get("labels", [])
        if not files or not labels:
            raise ValueError("Image classification requires labelled images")
        if len(files) != len(labels):
            raise ValueError("Image dataset has a different number of files and labels")

        images = []
        for filename in files:
            try:
                with Image.open(filename) as image:
                    image = image.convert("RGB").resize((64, 64))
                    images.append(np.asarray(image, dtype=np.float32).transpose(2, 0, 1) / 255.0)
            except OSError as exc:
                raise ValueError(f"Could not read image: {filename}") from exc

        X = torch.tensor(np.stack(images), dtype=torch.float32)
        y = torch.tensor(labels, dtype=torch.long)
        self._task = TaskType.IMAGE_CLASSIFICATION
        self._target_name = "label"
        self._num_features = 3 * 64 * 64
        self._num_classes = int(torch.unique(y).numel())
        self._label_map = meta.label_map
        if self._num_classes < 2:
            raise ValueError("Image classification requires at least two labels")
        self._log(f"Images: {len(X)} files, Classes: {self._num_classes}")
        return X, y

    def _prepare_tabular(self, data: dict, meta) -> tuple[torch.Tensor, torch.Tensor]:
        import pandas as pd
        import numpy as np

        df = data["dataframe"].copy()

        target = meta.target_column
        if not target:
            str_cols = df.select_dtypes(include=["object", "string"]).columns.tolist()
            if str_cols:
                target = str_cols[-1]
            else:
                target = df.columns[-1]

        y_raw = df[target].values
        X_raw = df.drop(columns=[target])

        numeric_cols = X_raw.select_dtypes(include=[np.number]).columns.tolist()
        if not numeric_cols:
            raise ValueError(
                f"Target column '{target}' is the only usable column. "
                "Training requires at least one numeric feature column."
            )
        X_raw = X_raw[numeric_cols]

        X = torch.tensor(X_raw.values, dtype=torch.float32)
        is_classification = self._resolve_task(y_raw)

        if is_classification:
            if y_raw.dtype.kind in "USOb":
                codes, uniques = pd.factorize(y_raw, sort=True)
                self._label_map = {str(u): int(i) for i, u in enumerate(uniques)}
                y = torch.tensor(codes, dtype=torch.long)
            else:
                self._label_map = None
                y = torch.tensor(y_raw.astype(np.int64), dtype=torch.long)
        else:
            self._label_map = meta.label_map
            y = torch.tensor(y_raw.astype(np.float32), dtype=torch.float32).unsqueeze(1)

        self._task = (
            TaskType.CLASSIFICATION if is_classification else TaskType.REGRESSION
        )
        self._target_name = target
        self._num_features = X.shape[1]
        self._num_classes = int(torch.unique(y).numel()) if is_classification else 0

        self._log(f"Features: {X.shape[1]} columns, Target: {target}")

        return X, y

    def _resolve_task(self, y_raw) -> bool:
        """Return True if the resolved target is a classification task."""
        import numpy as np

        if self.task_override in ("classification", "class"):
            return True
        if self.task_override in ("regression", "reg"):
            return False

        y_raw = np.asarray(y_raw)
        if y_raw.dtype.kind in "USOb":
            return True
        unique = np.unique(y_raw)
        return len(unique) <= 50

    def _make_loaders(self, X: torch.Tensor, y: torch.Tensor):
        n = len(X)
        n_test = int(n * self.test_split)
        n_val = int(n * self.val_split)

        if n - n_val - n_test < 1:
            n_val = 0
            n_test = min(n_test, n - 1)
        n_train = n - n_val - n_test
        n_train = max(n_train, 0)

        self.split = {
            "total": int(n),
            "train": int(n_train),
            "val": int(n_val),
            "test": int(n_test),
            "val_fraction": self.val_split,
            "test_fraction": self.test_split,
        }

        train_ds, val_ds, test_ds = random_split(
            TensorDataset(X, y), [n_train, n_val, n_test],
            generator=torch.Generator().manual_seed(42),
        )

        self._test_loader = DataLoader(test_ds, batch_size=self.batch_size, shuffle=False)

        train_loader = DataLoader(train_ds, batch_size=self.batch_size, shuffle=True)
        val_loader = DataLoader(val_ds, batch_size=self.batch_size, shuffle=False)

        self._log(
            f"  Split: train={n_train} ({n_train / n:.1%})  "
            f"val={n_val} ({n_val / n:.1%})  "
            f"test={n_test} ({n_test / n:.1%})"
        )
        return train_loader, val_loader

    def _build_model(self, input_dim: int):
        task = self._task

        if task == TaskType.IMAGE_CLASSIFICATION:
            self.model = ImageClassifier(self._num_classes).to(self.device)
            self.criterion = nn.CrossEntropyLoss()
            self.optimizer = build_optimizer(
                self.optimizer_name, self.model, lr=self.lr, **self.optimizer_kwargs
            )
            params = sum(p.numel() for p in self.model.parameters())
            self._log(f"Model: {self.model.__class__.__name__} ({params:,} params)")
            self._log(f"Optimizer: {self.optimizer.__class__.__name__} ({self.optimizer_name})")
            return
        if task in CLASSIFICATION_TASKS:
            self.model = TabularClassifier(input_dim, self._num_classes).to(self.device)
            self.criterion = nn.CrossEntropyLoss()
        else:
            self.model = TabularRegressor(input_dim).to(self.device)
            self.criterion = nn.MSELoss()

        self.optimizer = build_optimizer(
            self.optimizer_name, self.model, lr=self.lr, **self.optimizer_kwargs
        )

        params = sum(p.numel() for p in self.model.parameters())
        self._log(f"Model: {self.model.__class__.__name__} ({params:,} params)")
        self._log(f"Optimizer: {self.optimizer.__class__.__name__} ({self.optimizer_name})")

    def _fit(self, train_loader, val_loader):
        self._log(f"\nTraining for {self.epochs} epochs...\n")

        for epoch in range(1, self.epochs + 1):
            t0 = time.time()

            train_loss, train_acc = self._run_epoch(train_loader, train=True)
            val_loss, val_acc = self._run_epoch(val_loader, train=False)

            self.history["train_loss"].append(train_loss)
            self.history["val_loss"].append(val_loss)
            self.history["train_acc"].append(train_acc)
            self.history["val_acc"].append(val_acc)

            dt = time.time() - t0
            if train_acc is None:
                acc_str = ""
            elif val_acc is None:
                acc_str = f"acc={train_acc:.2%}/n/a"
            else:
                acc_str = f"acc={train_acc:.2%}/{val_acc:.2%}"
            self._log(
                f"  epoch {epoch:3d}/{self.epochs} | "
                f"loss={train_loss:.4f}/{val_loss:.4f} | "
                f"{acc_str} | {dt:.1f}s"
            )

        test_loss, test_acc = self._run_epoch(self._test_loader, train=False)
        if len(self._test_loader.dataset) == 0:
            self._test_metrics = {"loss": None, "note": "test set empty"}
        else:
            metric_key = "accuracy" if test_acc is not None else "mse"
            self._test_metrics = {"loss": test_loss, metric_key: test_acc if test_acc is not None else test_loss}

        test_line = f"Test: loss={test_loss:.4f}"
        if test_acc is not None:
            test_line += f", acc={test_acc:.2%}"
        self._log("\n" + test_line)

    def _run_epoch(self, loader, train: bool) -> tuple[float, float | None]:
        if len(loader.dataset) == 0:
            return 0.0, None

        self.model.train() if train else self.model.eval()

        total_loss = 0.0
        correct = 0
        total = 0
        is_classification = self.criterion.__class__.__name__ == "CrossEntropyLoss"

        with torch.set_grad_enabled(train):
            for X_batch, y_batch in loader:
                X_batch = X_batch.to(self.device)
                y_batch = y_batch.to(self.device)

                output = self.model(X_batch)
                if not is_classification:
                    output = output.squeeze(-1)
                    y_batch = y_batch.squeeze(-1)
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

    def _plot_curves(self):
        try:
            plot_path = plot_history(
                self.history,
                str(self._model_dir / PLOT_FILENAME),
                dataset_name=self.dataset.metadata.name,
                task_type=self._task.value,
                optimizer=self.optimizer_name,
                epochs=self.epochs,
            )
            self._log(f"Plot: {plot_path}")
        except Exception as e:
            self._log(f"Warning: could not render training curves: {e}")

    def _save(self):
        torch.save(self.model.state_dict(), self._model_dir / "model.pt")

        meta = {
            "dataset_id": self.dataset.metadata.id,
            "dataset_name": self.dataset.metadata.name,
            "task_type": self._task.value,
            "model_class": self.model.__class__.__name__,
            "num_features": self._num_features,
            "num_classes": self._num_classes,
            "num_params": int(sum(p.numel() for p in self.model.parameters())),
            "target_column": self._target_name,
            "label_map": self._label_map,
            "epochs": self.epochs,
            "batch_size": self.batch_size,
            "lr": self.lr,
            "optimizer": self.optimizer_name,
            "optimizer_kwargs": self.optimizer_kwargs,
            "split": self.split,
            "device": str(self.device),
            "history": self.history,
            "test": self._test_metrics,
            "created_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        }

        with open(self._model_dir / "metadata.json", "w") as f:
            json.dump(meta, f, indent=2)

        self._log(f"Saved to: {self._model_dir}")


__all__ = ["Trainer", "available_optimizers"]
