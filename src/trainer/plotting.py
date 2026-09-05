"""Training-curve plotting for TAM.

Uses matplotlib internally to render train/val loss and accuracy curves into a
single figure, saved alongside the trained model as `training_curves.png`.
"""

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt

PLOT_FILENAME = "training_curves.png"


def plot_history(
    history: dict,
    save_path: str,
    dataset_name: str = "",
    task_type: str = "",
    optimizer: str = "",
    epochs: int = 0,
) -> str:
    """Render the training history to a PNG and return the path.

    Args:
        history: Dict with train_loss, val_loss, train_acc, val_acc lists.
        save_path: Absolute path to write the PNG to.
        dataset_name, task_type, optimizer, epochs: Display labels.

    Returns:
        The path the plot was written to.
    """
    train_loss = history.get("train_loss", [])
    val_loss = history.get("val_loss", [])
    train_acc = history.get("train_acc", [])
    val_acc = history.get("val_acc", [])

    has_accuracy = any(a is not None for a in train_acc)
    epochs_run = len(train_loss)

    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(11, 4.2), dpi=130, sharex=True
    )
    fig.suptitle(
        f"{dataset_name} · {task_type}" + (f" · {optimizer}" if optimizer else ""),
        fontsize=12,
        fontweight="semibold",
    )

    xs = range(1, epochs_run + 1)

    ax1.plot(xs, train_loss, label="train", marker="o", markersize=3, linewidth=1.5)
    if val_loss:
        ax1.plot(xs, val_loss, label="val", marker="o", markersize=3, linewidth=1.5)
    ax1.set_title("Loss")
    ax1.set_xlabel("Epoch")
    ax1.set_ylabel("Loss")
    ax1.grid(True, alpha=0.25)
    ax1.legend(fontsize=9)

    if has_accuracy:
        ax2.plot(xs, train_acc, label="train acc", marker="o", markersize=3, linewidth=1.5)
        if any(a is not None for a in val_acc):
            ax2.plot(xs, val_acc, label="val acc", marker="o", markersize=3, linewidth=1.5)
        ax2.set_title("Accuracy")
        ax2.set_ylim(0, 1.05)
    else:
        ax2.plot(xs, val_loss, label="val loss", marker="o", markersize=3, linewidth=1.5)
        ax2.set_title("Val Loss")
    ax2.set_xlabel("Epoch")
    ax2.grid(True, alpha=0.25)
    ax2.legend(fontsize=9)

    fig.tight_layout(rect=(0, 0, 1, 0.94))
    fig.savefig(save_path, bbox_inches="tight", facecolor="white")
    plt.close(fig)

    return save_path


__all__ = ["plot_history", "PLOT_FILENAME"]