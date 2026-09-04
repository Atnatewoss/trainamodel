from enum import Enum
from dataclasses import dataclass, field
from typing import Optional


class DataType(Enum):
    TABULAR = "tabular"
    IMAGE = "image"
    AUDIO = "audio"
    TEXT = "text"


class TaskType(Enum):
    CLASSIFICATION = "classification"
    REGRESSION = "regression"
    IMAGE_CLASSIFICATION = "image_classification"
    OBJECT_DETECTION = "object_detection"
    AUDIO_CLASSIFICATION = "audio_classification"
    TEXT_CLASSIFICATION = "text_classification"
    TEXT_GENERATION = "text_generation"


@dataclass
class ColumnInfo:
    name: str
    dtype: str  # "int", "float", "str", "bool"
    nullable: bool = False
    unique_count: Optional[int] = None


@dataclass
class DatasetMetadata:
    id: str
    name: str
    data_type: DataType
    task_type: Optional[TaskType] = None
    num_rows: int = 0
    columns: list[ColumnInfo] = field(default_factory=list)
    target_column: Optional[str] = None
    label_map: Optional[dict[str, int]] = None
    source_path: Optional[str] = None
    created_at: str = ""
    size_bytes: int = 0
