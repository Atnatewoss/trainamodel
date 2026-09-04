#!/usr/bin/env python3
"""Test the dataset loading pipeline."""

import sys
import os
import csv
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))


def create_test_csv() -> str:
    tmp = tempfile.mkdtemp(prefix="tam_test_")
    csv_path = os.path.join(tmp, "test_data.csv")

    with open(csv_path, "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["feature1", "feature2", "feature3", "label"])
        for i in range(200):
            writer.writerow([i * 0.1, i * 0.5, i * 0.01, "cat" if i % 2 == 0 else "dog"])

    return csv_path


def create_test_images() -> str:
    tmp = tempfile.mkdtemp(prefix="tam_test_img_")
    cat_dir = os.path.join(tmp, "cat")
    dog_dir = os.path.join(tmp, "dog")
    os.makedirs(cat_dir)
    os.makedirs(dog_dir)

    for i in range(5):
        Path(os.path.join(cat_dir, f"cat_{i}.png")).write_bytes(b"\x89PNG\r\n\x1a\n")
        Path(os.path.join(dog_dir, f"dog_{i}.png")).write_bytes(b"\x89PNG\r\n\x1a\n")

    return tmp


def test_tabular_loading():
    print("=== Test: Tabular (CSV) Loading ===")
    from src.dataset import Dataset

    csv_path = create_test_csv()
    print(f"  Created test CSV: {csv_path}")

    ds = Dataset(csv_path, name="test_csv")
    ds.load()

    print(f"  {ds}")
    print(f"  Rows: {ds.metadata.num_rows}")
    print(f"  Columns: {[c.name for c in ds.metadata.columns]}")
    print(f"  Task: {ds.metadata.task_type.value}")
    print(f"  Saved to: ~/.tam/datasets/{ds.metadata.id}/metadata.json")
    print()
    return True


def test_tabular_json():
    print("=== Test: Tabular (JSON) Loading ===")
    import json
    from src.dataset import Dataset

    tmp = tempfile.mkdtemp(prefix="tam_test_json_")
    json_path = os.path.join(tmp, "test_data.json")

    data = [
        {"x": i, "y": i * 2, "category": "A" if i % 3 == 0 else "B"}
        for i in range(100)
    ]

    with open(json_path, "w") as f:
        json.dump(data, f)

    ds = Dataset(json_path, name="test_json")
    ds.load()

    print(f"  {ds}")
    print(f"  Rows: {ds.metadata.num_rows}")
    print(f"  Columns: {[c.name for c in ds.metadata.columns]}")
    print(f"  Task: {ds.metadata.task_type.value}")
    print()
    return True


def test_image_loading():
    print("=== Test: Image (directory) Loading ===")
    from src.dataset import Dataset

    img_dir = create_test_images()
    print(f"  Created test image dir: {img_dir}")

    ds = Dataset(img_dir, name="test_images")
    ds.load()

    print(f"  {ds}")
    print(f"  Rows: {ds.metadata.num_rows}")
    print(f"  Classes: {ds.metadata.label_map}")
    print(f"  Task: {ds.metadata.task_type.value}")
    print()
    return True


def main():
    print("TAM Dataset Loading Tests\n")

    tests = [
        ("Tabular CSV", test_tabular_loading),
        ("Tabular JSON", test_tabular_json),
        ("Images", test_image_loading),
    ]

    passed = 0
    failed = 0

    for name, test_fn in tests:
        try:
            if test_fn():
                passed += 1
        except Exception as e:
            print(f"  FAILED: {e}")
            failed += 1

    print(f"Results: {passed} passed, {failed} failed")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
