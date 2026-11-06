from PIL import Image

from src.dataset import Dataset
from src.trainer import Trainer


def test_image_folder_classification_smoke(tmp_path):
    for label, color in (("dark", (10, 10, 10)), ("light", (245, 245, 245))):
        directory = tmp_path / label
        directory.mkdir()
        for index in range(3):
            Image.new("RGB", (12, 12), color=color).save(directory / f"{index}.png")

    dataset = Dataset(str(tmp_path), name="contrast").load()
    result = Trainer(dataset, epochs=1, batch_size=2, device="cpu", val_split=0, test_split=0).train()

    assert dataset.metadata.task_type.value == "image_classification"
    assert result["split"]["total"] == 6
    assert result["test"]["note"] == "test set empty"
