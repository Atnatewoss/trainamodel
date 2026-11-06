import io
import tarfile
import zipfile

import pytest

from src.dataset import Dataset
from src.dataset.loaders.archive import ArchiveLoader


def test_dataset_loads_csv_from_tar_gz_archive(tmp_path):
    archive_path = tmp_path / "rows.tar.gz"
    content = b"feature,target\n1,0\n2,1\n"

    with tarfile.open(archive_path, "w:gz") as archive:
        member = tarfile.TarInfo("rows.csv")
        member.size = len(content)
        archive.addfile(member, io.BytesIO(content))

    dataset = Dataset(str(archive_path), name="archive rows").load()

    assert dataset.metadata.data_type.value == "tabular"
    assert dataset.data["num_rows"] == 2


def test_archive_loader_rejects_zip_path_traversal(tmp_path):
    archive_path = tmp_path / "unsafe.zip"
    with zipfile.ZipFile(archive_path, "w") as archive:
        archive.writestr("../outside.csv", "feature,target\n1,0\n")

    with pytest.raises(ValueError, match="escapes extraction directory"):
        ArchiveLoader().load(archive_path)
