from pathlib import Path

import pytest

from src.dataset.huggingface import download_dataset_file


def test_huggingface_adapter_requires_a_file_when_repo_has_multiple(monkeypatch, tmp_path):
    class Api:
        def list_repo_files(self, **_):
            return ["train.csv", "test.parquet", "README.md"]

    monkeypatch.setitem(__import__("sys").modules, "huggingface_hub", type("Hub", (), {"HfApi": Api, "hf_hub_download": lambda **_: "unused"}))

    with pytest.raises(ValueError, match="multiple supported files"):
        download_dataset_file("owner/dataset", destination=tmp_path)


def test_huggingface_adapter_downloads_the_selected_supported_file(monkeypatch, tmp_path):
    destination = tmp_path / "hub"
    expected = destination / "data" / "train.csv"

    class Api:
        def list_repo_files(self, **_):
            return ["data/train.csv", "README.md"]

    def download(**kwargs):
        assert kwargs["repo_type"] == "dataset"
        assert kwargs["filename"] == "data/train.csv"
        expected.parent.mkdir(parents=True, exist_ok=True)
        expected.write_text("feature,target\n1,0\n")
        return str(expected)

    monkeypatch.setitem(__import__("sys").modules, "huggingface_hub", type("Hub", (), {"HfApi": Api, "hf_hub_download": download}))

    result = download_dataset_file("owner/dataset", destination=destination)

    assert result == expected
