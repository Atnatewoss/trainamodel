import json

import polars as pl

from src.dataset.loaders.tabular import TabularLoader


def test_polars_loads_csv_and_tsv(tmp_path):
    csv_path = tmp_path / "rows.csv"
    tsv_path = tmp_path / "rows.tsv"
    csv_path.write_text("feature,target\n1,2\n3,4\n")
    tsv_path.write_text("feature\ttarget\n1\t2\n3\t4\n")

    loader = TabularLoader()
    assert loader.load(csv_path)["num_rows"] == 2
    assert loader.load(tsv_path)["dataframe"].columns.tolist() == ["feature", "target"]


def test_polars_loads_jsonl_and_parquet(tmp_path):
    jsonl_path = tmp_path / "rows.jsonl"
    parquet_path = tmp_path / "rows.parquet"
    jsonl_path.write_text("\n".join(json.dumps({"feature": value, "target": value * 2}) for value in (1, 3)))

    loader = TabularLoader()
    jsonl_data = loader.load(jsonl_path)
    pl.DataFrame(jsonl_data["dataframe"]).write_parquet(parquet_path)

    assert jsonl_data["num_rows"] == 2
    assert loader.load(parquet_path)["dataframe"].iloc[1]["target"] == 6
