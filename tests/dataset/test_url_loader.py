from pathlib import Path

import pytest

from src.dataset.loaders.url import URLLoader


def test_url_loader_uses_pooch_cache(monkeypatch, tmp_path):
    downloaded = tmp_path / "rows.csv"
    downloaded.write_text("feature,target\n1,0\n")
    calls = {}

    def retrieve(**kwargs):
        calls.update(kwargs)
        return str(downloaded)

    import pooch

    monkeypatch.setattr(pooch, "retrieve", retrieve)

    result = URLLoader().load("https://example.test/rows.csv")

    assert Path(result["local_path"]) == downloaded
    assert calls["url"] == "https://example.test/rows.csv"
    assert calls["known_hash"] is None


def test_url_loader_rejects_download_over_size_limit(monkeypatch, tmp_path):
    downloaded = tmp_path / "large.csv"
    downloaded.write_bytes(b"x" * 11)

    import pooch

    monkeypatch.setattr(pooch, "retrieve", lambda **_: str(downloaded))

    with pytest.raises(ValueError, match="Downloaded file too large"):
        URLLoader(max_size_bytes=10).load("https://example.test/large.csv")

    assert not downloaded.exists()
