from dataclasses import dataclass, field
from src.common.types import DataType, TaskType, DatasetMetadata


@dataclass
class ValidationResult:
    valid: bool
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    metadata: DatasetMetadata | None = None


class DatasetValidator:
    def validate(self, loaded_data: dict, data_type: DataType) -> ValidationResult:
        result = ValidationResult(valid=True)

        if data_type == DataType.TABULAR:
            self._validate_tabular(loaded_data, result)
        elif data_type == DataType.IMAGE:
            self._validate_image(loaded_data, result)
        elif data_type == DataType.AUDIO:
            self._validate_audio(loaded_data, result)

        if result.errors:
            result.valid = False

        return result

    def _validate_tabular(self, data: dict, result: ValidationResult):
        df = data.get("dataframe")
        if df is None:
            result.errors.append("No dataframe found in loaded data")
            return

        if len(df) == 0:
            result.errors.append("Dataset is empty (0 rows)")
            return

        if len(df.columns) == 0:
            result.errors.append("Dataset has no columns")
            return

        if len(df) < 100:
            result.warnings.append(
                f"Small dataset ({len(df)} rows). Results may not be reliable."
            )

        null_pct = df.isnull().sum().sum() / (len(df) * len(df.columns))
        if null_pct > 0.3:
            result.warnings.append(
                f"High null percentage ({null_pct:.1%}). Consider cleaning the data."
            )

        numeric_cols = df.select_dtypes(include=["number"]).columns.tolist()
        if len(numeric_cols) == 0 and len(df.columns) > 1:
            result.warnings.append("No numeric columns found. Training may need encoding.")

    def _validate_image(self, data: dict, result: ValidationResult):
        files = data.get("files", [])
        labels = data.get("labels", [])

        if len(files) == 0:
            result.errors.append("No image files found")
            return

        if len(labels) == 0:
            result.warnings.append("No labels found. This may be an unlabeled dataset.")

        if len(files) < 50:
            result.warnings.append(
                f"Small dataset ({len(files)} images). Consider adding more data."
            )

    def _validate_audio(self, data: dict, result: ValidationResult):
        files = data.get("files", [])
        labels = data.get("labels", [])

        if len(files) == 0:
            result.errors.append("No audio files found")
            return

        if len(labels) == 0:
            result.warnings.append("No labels found. This may be an unlabeled dataset.")

        if len(files) < 50:
            result.warnings.append(
                f"Small dataset ({len(files)} audio files). Consider adding more data."
            )


def auto_detect_task(metadata: DatasetMetadata) -> TaskType:
    if metadata.data_type == DataType.IMAGE:
        if metadata.label_map and len(metadata.label_map) <= 100:
            return TaskType.IMAGE_CLASSIFICATION
        return TaskType.IMAGE_CLASSIFICATION

    if metadata.data_type == DataType.AUDIO:
        return TaskType.AUDIO_CLASSIFICATION

    if metadata.data_type == DataType.TABULAR:
        if metadata.target_column:
            target_col = None
            for col in metadata.columns:
                if col.name == metadata.target_column:
                    target_col = col
                    break

            if target_col:
                if target_col.unique_count and target_col.unique_count <= 20:
                    return TaskType.CLASSIFICATION
                elif target_col.dtype in ("int", "float"):
                    if target_col.unique_count and target_col.unique_count > 50:
                        return TaskType.REGRESSION
                    return TaskType.CLASSIFICATION

        return TaskType.CLASSIFICATION

    return TaskType.CLASSIFICATION
