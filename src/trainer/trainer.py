import json
import math
import time
from pathlib import Path

import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Subset, TensorDataset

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

INIT_MODES = ("scratch", "finetune")
BACKBONE_LR_FACTOR = 0.1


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
        init_mode: str = "scratch",
        base_model_id: str | None = None,
        freeze_backbone: bool = False,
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
        self.init_mode = (init_mode or "scratch").lower()
        self.base_model_id = base_model_id
        self.freeze_backbone = bool(freeze_backbone)
        self.model = None
        self.history = {"train_loss": [], "val_loss": [], "train_acc": [], "val_acc": []}
        self.split = {}
        self._test_metrics = {}
        self._transfer = {}
        self._scheduler = None
        self._steps_per_epoch = 0
        self.log_lines: list[str] = []

    def _log(self, message: str = "") -> None:
        """Record a training log line and mirror it to stdout."""
        self.log_lines.append(message)
        print(message)

    def train(self) -> dict:
        ensure_dirs()

        if self.init_mode not in INIT_MODES:
            raise ValueError(
                f"Unknown init_mode '{self.init_mode}'. Available: {', '.join(INIT_MODES)}"
            )
        if self.init_mode == "finetune" and not self.base_model_id:
            raise ValueError("Fine-tuning requires a base_model_id.")
        if self.init_mode == "scratch" and self.base_model_id:
            raise ValueError("base_model_id is only valid with init_mode='finetune'.")
        if self.epochs < 1:
            raise ValueError(f"epochs must be >= 1, got {self.epochs}")
        if self.batch_size < 1:
            raise ValueError(f"batch_size must be >= 1, got {self.batch_size}")
        if self.lr <= 0:
            raise ValueError(f"lr must be > 0, got {self.lr}")

        if not (0.0 <= self.val_split and 0.0 <= self.test_split and self.val_split + self.test_split < 1.0):
            raise ValueError(
                f"Invalid split: val_split={self.val_split}, test_split={self.test_split}. "
                "Both must be >= 0 and their sum must be < 1."
            )

        self._model_dir = MODELS_DIR / self._output_model_id()
        self._model_dir.mkdir(parents=True, exist_ok=True)

        self._log(f"Device: {device_info(self.device)}")
        self._log(f"Dataset: {self.dataset.metadata.name} ({self.dataset.metadata.num_rows} rows)")
        self._log(
            f"Init: {self.init_mode}"
            + (f" from {self.base_model_id}" if self.init_mode == "finetune" else " (random weights)")
        )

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

        split = TensorDataset(X, y)
        train_idx, val_idx, test_idx = self._split_indices(y, n_val, n_test)

        if len(train_idx) < 2:
            raise ValueError(
                "Training needs at least 2 samples after the split. "
                "Reduce val_split/test_split or add more rows."
            )

        self.split = {
            "total": int(n),
            "train": len(train_idx),
            "val": len(val_idx),
            "test": len(test_idx),
            "val_fraction": self.val_split,
            "test_fraction": self.test_split,
        }

        train_ds = Subset(split, train_idx.tolist())
        val_ds = Subset(split, val_idx.tolist())
        test_ds = Subset(split, test_idx.tolist())

        self._test_loader = DataLoader(test_ds, batch_size=self.batch_size, shuffle=False)

        # BatchNorm1d needs more than one sample per batch in training mode.
        drop_last = len(train_idx) % self.batch_size == 1
        train_loader = DataLoader(
            train_ds, batch_size=self.batch_size, shuffle=True, drop_last=drop_last
        )
        val_loader = DataLoader(val_ds, batch_size=self.batch_size, shuffle=False)
        self._steps_per_epoch = len(train_loader)

        self._log(
            f"  Split: train={len(train_idx)} ({len(train_idx) / n:.1%})  "
            f"val={len(val_idx)} ({len(val_idx) / n:.1%})  "
            f"test={len(test_idx)} ({len(test_idx) / n:.1%})"
        )
        return train_loader, val_loader

    def _split_indices(self, y: torch.Tensor, n_val: int, n_test: int):
        """Return deterministic train/val/test indices.

        Classification is stratified per class (as scikit-learn and the
        Hugging Face Trainer do by default); regression uses a shuffled split.
        """
        import numpy as np

        labels = y.detach().cpu().numpy() if hasattr(y, "detach") else np.asarray(y)
        n = len(labels)
        rng = np.random.default_rng(42)

        if self._task not in CLASSIFICATION_TASKS:
            order = rng.permutation(n)
            return order[n_val + n_test:], order[n_test:n_test + n_val], order[:n_test]

        train_idx: list[int] = []
        val_idx: list[int] = []
        test_idx: list[int] = []
        for label in np.unique(labels):
            idx = np.flatnonzero(labels == label)
            rng.shuffle(idx)
            count = len(idx)
            class_test = int(round(count * self.test_split))
            class_val = int(round(count * self.val_split))
            if count >= 3:
                class_test = min(class_test, count - 1)
                class_val = min(class_val, count - 1 - class_test)
            else:
                # Too few samples to hold any back without losing the class.
                class_test = class_val = 0
            test_idx.extend(idx[:class_test].tolist())
            val_idx.extend(idx[class_test:class_test + class_val].tolist())
            train_idx.extend(idx[class_test + class_val:].tolist())

        return np.asarray(train_idx), np.asarray(val_idx), np.asarray(test_idx)

    def _output_model_id(self) -> str:
        """Keep the base checkpoint intact when fine-tuning on its own dataset."""
        base_id = self.dataset.metadata.id
        if self.init_mode != "finetune":
            return base_id
        candidate = f"{base_id}_ft"
        suffix = 2
        while candidate == self.base_model_id:
            candidate = f"{base_id}_ft{suffix}"
            suffix += 1
        return candidate

    def _head_module(self) -> nn.Module:
        if isinstance(self.model, ImageClassifier):
            return self.model.classifier[-1]
        return self.model.net[-1]

    def _load_base_weights(self) -> None:
        base_dir = MODELS_DIR / self.base_model_id
        checkpoint = base_dir / "model.pt"
        meta_path = base_dir / "metadata.json"
        if not checkpoint.exists() or not meta_path.exists():
            raise FileNotFoundError(
                f"Base model '{self.base_model_id}' has no trained checkpoint to fine-tune from."
            )

        base_meta = json.loads(meta_path.read_text())
        base_class = base_meta.get("model_class")
        if base_class != self.model.__class__.__name__:
            raise ValueError(
                f"Base model '{self.base_model_id}' is a {base_class}, but this dataset trains a "
                f"{self.model.__class__.__name__}. Fine-tuning needs the same architecture."
            )

        base_state = torch.load(checkpoint, map_location=self.device, weights_only=True)
        own_state = self.model.state_dict()
        compatible = {
            key: tensor
            for key, tensor in base_state.items()
            if key in own_state and own_state[key].shape == tensor.shape
        }
        self.model.load_state_dict(compatible, strict=False)
        reinit = [key for key in own_state if key not in compatible]

        head = self._head_module()
        head_reset = self._head_needs_reset(base_meta)
        if head_reset:
            head.reset_parameters()
            reinit = sorted(set(reinit) | {f"{name}" for name, _ in head.named_parameters()})

        self._transfer = {
            "base_model_id": self.base_model_id,
            "transferred_tensors": len(compatible),
            "reinitialized_tensors": len(reinit),
            "head_reset": head_reset,
        }
        self._log(
            f"Transfer: {len(compatible)} tensors loaded from {self.base_model_id}, "
            f"{len(reinit)} re-initialized"
            + (" (head reset for new label space)" if head_reset else "")
        )

    def _head_needs_reset(self, base_meta: dict) -> bool:
        if self._task in CLASSIFICATION_TASKS:
            return (
                base_meta.get("num_classes") != self._num_classes
                or base_meta.get("label_map") != self._label_map
            )
        return base_meta.get("target_column") != self._target_name

    def _apply_freezing(self) -> None:
        if not self.freeze_backbone:
            return
        head_ids = {id(p) for p in self._head_module().parameters()}
        for param in self.model.parameters():
            param.requires_grad = id(param) in head_ids
        self._log("Freeze: backbone frozen, training the output head only")

    def _optimizer_groups(self):
        if self.init_mode != "finetune":
            return self.model
        head_ids = {id(p) for p in self._head_module().parameters()}
        backbone = [
            p for p in self.model.parameters() if p.requires_grad and id(p) not in head_ids
        ]
        head = [p for p in self._head_module().parameters() if p.requires_grad]
        groups = []
        if backbone:
            groups.append({"params": backbone, "lr": self.lr * BACKBONE_LR_FACTOR})
        if head:
            groups.append({"params": head, "lr": self.lr})
        return groups or self.model

    def _build_scheduler(self):
        if self.init_mode != "finetune" or self._steps_per_epoch < 1:
            return None
        total = self.epochs * self._steps_per_epoch
        warmup = max(1, total // 10)

        def lr_lambda(step: int) -> float:
            if step < warmup:
                return (step + 1) / warmup
            progress = (step - warmup) / max(1, total - warmup)
            return 0.1 + 0.9 * 0.5 * (1.0 + math.cos(math.pi * min(progress, 1.0)))

        self._log(f"Schedule: linear warmup {warmup} steps, cosine decay to 10% of peak lr")
        return torch.optim.lr_scheduler.LambdaLR(self.optimizer, lr_lambda)

    def _build_model(self, input_dim: int):
        task = self._task

        if task == TaskType.IMAGE_CLASSIFICATION:
            self.model = ImageClassifier(self._num_classes).to(self.device)
            self.criterion = nn.CrossEntropyLoss()
        elif task in CLASSIFICATION_TASKS:
            self.model = TabularClassifier(input_dim, self._num_classes).to(self.device)
            self.criterion = nn.CrossEntropyLoss()
        else:
            self.model = TabularRegressor(input_dim).to(self.device)
            self.criterion = nn.MSELoss()

        if self.init_mode == "finetune":
            self._load_base_weights()
            self._apply_freezing()

        self.optimizer = build_optimizer(
            self.optimizer_name, self._optimizer_groups(), lr=self.lr, **self.optimizer_kwargs
        )
        self._scheduler = self._build_scheduler()

        params = sum(p.numel() for p in self.model.parameters())
        trainable = sum(p.numel() for p in self.model.parameters() if p.requires_grad)
        self._log(f"Model: {self.model.__class__.__name__} ({params:,} params, {trainable:,} trainable)")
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

    def _set_model_mode(self, train: bool) -> None:
        self.model.train(train)
        if train and self.freeze_backbone:
            # Frozen BatchNorm/dropout layers must stay in inference mode.
            self.model.eval()
            self._head_module().train()

    def _run_epoch(self, loader, train: bool) -> tuple[float, float | None]:
        if len(loader.dataset) == 0:
            return 0.0, None

        self._set_model_mode(train)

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
                    if self._scheduler is not None:
                        self._scheduler.step()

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
            "init_mode": self.init_mode,
            "base_model_id": self.base_model_id,
            "freeze_backbone": self.freeze_backbone,
            "transfer": self._transfer,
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
