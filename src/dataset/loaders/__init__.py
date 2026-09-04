from src.dataset.loaders.tabular import TabularLoader
from src.dataset.loaders.image import ImageLoader
from src.dataset.loaders.audio import AudioLoader
from src.dataset.loaders.archive import ArchiveLoader
from src.dataset.loaders.url import URLLoader

__all__ = [
    "TabularLoader",
    "ImageLoader",
    "AudioLoader",
    "ArchiveLoader",
    "URLLoader",
]
