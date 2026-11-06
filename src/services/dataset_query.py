"""Safe, bounded SQL previews over tabular dataset files."""

from pathlib import Path
import re


class DatasetQueryError(ValueError):
    """Raised when a dataset query cannot safely run."""


_READ_ONLY = re.compile(r"^\s*(select|with)\b", re.IGNORECASE)
_FORBIDDEN = re.compile(
    r"\b(attach|copy|create|delete|drop|export|insert|install|load|pragma|update)\b|;",
    re.IGNORECASE,
)
_SUPPORTED = {".csv", ".tsv", ".json", ".jsonl", ".parquet"}


def query_dataset(source: str | Path, sql: str, *, limit: int = 100) -> dict:
    """Run a read-only query against a single file as the ``dataset`` relation.

    DuckDB executes directly against disk and can spill intermediate work to its
    temp directory, so loading a preview does not first materialize the file in
    pandas. Results are bounded by ``limit``.
    """
    if not 1 <= limit <= 1_000:
        raise DatasetQueryError("Query limit must be between 1 and 1000")
    if not sql or not _READ_ONLY.match(sql) or _FORBIDDEN.search(sql):
        raise DatasetQueryError("Only a single read-only SELECT or WITH query is allowed")

    path = Path(source).expanduser().resolve()
    if not path.is_file():
        raise DatasetQueryError(f"Dataset file not found: {path}")
    if path.suffix.lower() not in _SUPPORTED:
        raise DatasetQueryError(
            f"DuckDB preview supports CSV, TSV, JSON, JSONL, and Parquet files, not {path.suffix or 'this format'}"
        )

    import duckdb

    con = duckdb.connect(":memory:")
    try:
        path_sql = str(path).replace("'", "''")
        suffix = path.suffix.lower()
        if suffix == ".parquet":
            relation = f"read_parquet('{path_sql}')"
        elif suffix in {".json", ".jsonl"}:
            relation = f"read_json_auto('{path_sql}')"
        else:
            delimiter = "\\t" if suffix == ".tsv" else ","
            relation = f"read_csv_auto('{path_sql}', delim='{delimiter}')"
        con.execute(f"CREATE VIEW dataset AS SELECT * FROM {relation}")
        cursor = con.execute(f"SELECT * FROM ({sql}) AS tam_query LIMIT ?", [limit])
        columns = [column[0] for column in cursor.description]
        rows = [dict(zip(columns, row)) for row in cursor.fetchall()]
        return {"columns": columns, "rows": rows, "returned_rows": len(rows), "limit": limit}
    except Exception as exc:
        raise DatasetQueryError(f"Query failed: {exc}") from exc
    finally:
        con.close()
