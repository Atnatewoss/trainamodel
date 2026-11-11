"""Concurrent access behavior for SQLite-backed services."""

import threading

from src.db.repositories import DatasetRepository
from src.db.sync import sync_datasets
from src.db.models import DatasetRecord
from src.services.dataset import DatasetService
from tests.db.test_services_db import _write_dataset


class TestConcurrentAccess:
    def test_concurrent_lists_are_safe(self, tmp_path, session_factory):
        base = tmp_path / "datasets"
        for i in range(5):
            _write_dataset(base, f"ds{i}")

        errors: list[Exception] = []
        results: list[list[dict]] = []

        def run():
            svc = DatasetService(base_dir=base, session_factory=session_factory)
            try:
                results.append(svc.list())
            except Exception as exc:  # pragma: no cover - failure reporting
                errors.append(exc)

        threads = [threading.Thread(target=run) for _ in range(4)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        assert errors == []
        assert all(len(result) == 5 for result in results)
        assert all({item["id"] for item in result} == {f"ds{i}" for i in range(5)} for result in results)

    def test_concurrent_writes_on_separate_sessions(self, tmp_path, session_factory):
        """Each thread uses its own session; WAL and the busy timeout absorb
        write contention."""
        errors: list[Exception] = []

        def run(index: int):
            try:
                with session_factory() as session:
                    DatasetRepository(session).upsert(
                        DatasetRecord(
                            id=f"writer-{index}",
                            name=f"Writer {index}",
                            path=f"/tmp/writer-{index}",
                        )
                    )
                    session.commit()
            except Exception as exc:  # pragma: no cover - failure reporting
                errors.append(exc)

        threads = [threading.Thread(target=run, args=(i,)) for i in range(8)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        assert errors == []
        with session_factory() as session:
            rows = DatasetRepository(session).list()
        assert len(rows) == 8

    def test_reader_sees_committed_writes_from_another_thread(self, tmp_path, session_factory):
        base = tmp_path / "datasets"
        svc = DatasetService(base_dir=base, session_factory=session_factory)
        assert svc.list() == []

        def run():
            _write_dataset(base, "late")

        thread = threading.Thread(target=run)
        thread.start()
        thread.join()

        assert [item["id"] for item in svc.list()] == ["late"]

    def test_parallel_syncs_do_not_duplicate_rows(self, tmp_path, session_factory):
        base = tmp_path / "datasets"
        for i in range(3):
            _write_dataset(base, f"ds{i}")

        barrier = threading.Barrier(3)

        def run():
            with session_factory() as session:
                barrier.wait()
                sync_datasets(session, base)
                session.commit()

        threads = [threading.Thread(target=run) for _ in range(3)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        with session_factory() as session:
            assert len(DatasetRepository(session).list()) == 3
