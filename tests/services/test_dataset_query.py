import pytest

from src.services.dataset_query import DatasetQueryError, query_dataset


def test_query_csv_without_pandas_materialization(tmp_path):
    source = tmp_path / "records.csv"
    source.write_text("name,score\na,3\nb,8\nc,5\n")

    result = query_dataset(source, "SELECT name, score FROM dataset WHERE score >= 5", limit=10)

    assert result["columns"] == ["name", "score"]
    assert result["rows"] == [{"name": "b", "score": 8}, {"name": "c", "score": 5}]


@pytest.mark.parametrize("sql", ["DELETE FROM dataset", "SELECT * FROM dataset; DROP VIEW dataset", ""])
def test_query_rejects_mutating_or_empty_sql(tmp_path, sql):
    source = tmp_path / "records.csv"
    source.write_text("name\na\n")

    with pytest.raises(DatasetQueryError, match="read-only"):
        query_dataset(source, sql)
