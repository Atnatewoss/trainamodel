from abc import ABC, abstractmethod
from pathlib import Path
from src.common.types import DataType


class BaseLoader(ABC):
    @abstractmethod
    def can_load(self, source: Path) -> bool:
        pass

    @abstractmethod
    def load(self, source: Path) -> dict:
        pass

    @abstractmethod
    def detect_data_type(self) -> DataType:
        pass
