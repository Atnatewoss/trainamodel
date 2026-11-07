import json
from pathlib import Path

import pytest

from src.dataset import Dataset
from src.trainer import Trainer
import src.trainer.trainer as trainer_module


@pytest.fixture(autouse=True)
def isolated_models_dir(tmp_path, monkeypatch):
    models_dir = tmp_path / "models"
    models_dir.mkdir()
    monkeypatch.setattr(trainer_module, "MODELS_DIR", models_dir)
    return models_dir


def _write_csv(path: Path, labels: list[str]) -> Path:
    rows = ["f1,f2,label"]
    for index in range(24):
        label = labels[index % len(labels)]
        rows.append(f"{index % 7},{(index * 3) % 5},{label}")
    path.write_text("\n".join(rows) + "\n")
    return path


def _train(csv: Path, **kwargs) -> dict:
    dataset = Dataset(str(csv), name=csv.stem).load()
    return Trainer(
        dataset, epochs=2, batch_size=4, device="cpu", val_split=0.2, test_split=0.2, **kwargs
    ).train()


def test_scratch_is_default_and_records_mode(tmp_path):
    result = _train(_write_csv(tmp_path / "a.csv", ["yes", "no"]))
    meta = json.loads((Path(result["model_path"]) / "metadata.json").read_text())
    assert meta["init_mode"] == "scratch"
    assert meta["base_model_id"] is None


def test_finetune_preserves_base_and_resets_head_for_new_labels(tmp_path):
    base = _train(_write_csv(tmp_path / "a.csv", ["yes", "no"]))
    base_id = Path(base["model_path"]).name
    base_bytes = (Path(base["model_path"]) / "model.pt").read_bytes()

    result = _train(
        _write_csv(tmp_path / "b.csv", ["red", "green", "blue"]),
        init_mode="finetune",
        base_model_id=base_id,
        lr=0.0001,
    )
    out_id = Path(result["model_path"]).name
    assert out_id != base_id
    assert (Path(base["model_path"]) / "model.pt").read_bytes() == base_bytes

    meta = json.loads((Path(result["model_path"]) / "metadata.json").read_text())
    assert meta["init_mode"] == "finetune"
    assert meta["base_model_id"] == base_id
    assert meta["transfer"]["head_reset"] is True
    assert meta["transfer"]["transferred_tensors"] > 0


def test_finetune_frozen_backbone_trains_only_head(tmp_path):
    base = _train(_write_csv(tmp_path / "a.csv", ["yes", "no"]))
    base_id = Path(base["model_path"]).name

    dataset = Dataset(str(_write_csv(tmp_path / "c.csv", ["yes", "no"])), name="c").load()
    trainer = Trainer(
        dataset,
        epochs=1,
        batch_size=4,
        device="cpu",
        val_split=0.2,
        test_split=0.2,
        init_mode="finetune",
        base_model_id=base_id,
        freeze_backbone=True,
    )
    trainer.train()
    head_ids = {id(p) for p in trainer._head_module().parameters()}
    trainable = {id(p) for p in trainer.model.parameters() if p.requires_grad}
    assert trainable == head_ids
    assert len(trainer.optimizer.param_groups) == 1


def test_finetune_discriminative_lr_groups(tmp_path):
    base = _train(_write_csv(tmp_path / "a.csv", ["yes", "no"]))
    base_id = Path(base["model_path"]).name

    dataset = Dataset(str(_write_csv(tmp_path / "c.csv", ["yes", "no"])), name="c").load()
    trainer = Trainer(
        dataset,
        epochs=1,
        batch_size=4,
        device="cpu",
        val_split=0.2,
        test_split=0.2,
        init_mode="finetune",
        base_model_id=base_id,
        lr=0.001,
    )
    trainer.train()
    assert len(trainer.optimizer.param_groups) == 2
    assert trainer.optimizer.param_groups[0]["initial_lr"] == pytest.approx(0.0001)
    assert trainer.optimizer.param_groups[1]["initial_lr"] == pytest.approx(0.001)
    backbone_lr = trainer.optimizer.param_groups[0]["lr"]
    head_lr = trainer.optimizer.param_groups[1]["lr"]
    assert backbone_lr == pytest.approx(head_lr * 0.1)


def test_finetune_requires_base(tmp_path):
    csv = _write_csv(tmp_path / "a.csv", ["yes", "no"])
    with pytest.raises(ValueError):
        _train(csv, init_mode="finetune")
    with pytest.raises(FileNotFoundError):
        _train(csv, init_mode="finetune", base_model_id="does-not-exist")


def test_scratch_rejects_base_model(tmp_path):
    csv = _write_csv(tmp_path / "a.csv", ["yes", "no"])
    with pytest.raises(ValueError):
        _train(csv, init_mode="scratch", base_model_id="whatever")


def test_finetune_rejects_mismatched_architecture(tmp_path, isolated_models_dir):
    base = _train(_write_csv(tmp_path / "a.csv", ["yes", "no"]))
    base_id = Path(base["model_path"]).name
    meta_path = isolated_models_dir / base_id / "metadata.json"
    meta = json.loads(meta_path.read_text())
    meta["model_class"] = "ImageClassifier"
    meta_path.write_text(json.dumps(meta))

    with pytest.raises(ValueError, match="same architecture"):
        _train(
            _write_csv(tmp_path / "b.csv", ["yes", "no"]),
            init_mode="finetune",
            base_model_id=base_id,
        )