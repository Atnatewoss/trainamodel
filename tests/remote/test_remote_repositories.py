"""Remote job and provider config repositories, including concurrency."""

from __future__ import annotations

import threading

import pytest

from src.db.models import RemoteJobRecord
from src.db.repositories import (
    ProviderConfigCredentialError,
    ProviderConfigRepository,
    RemoteJobRepository,
    RemoteJobNotFoundError,
    remote_job_to_dict,
)
from src.remote.lifecycle import ConcurrentJobUpdateError, InvalidJobTransitionError, JobStatus


def _add_job(session_factory, job_id="job1", **fields):
    record = RemoteJobRecord(
        id=job_id,
        provider="mock",
        model_id="ds1",
        config={"dataset_id": "ds1"},
        status=fields.pop("status", JobStatus.QUEUED.value),
        **fields,
    )
    with session_factory() as session:
        RemoteJobRepository(session).add(record)
        session.commit()
    return job_id


class TestRemoteJobRepository:
    def test_add_get_list(self, session_factory):
        _add_job(session_factory, "a")
        _add_job(session_factory, "b")
        with session_factory() as session:
            repo = RemoteJobRepository(session)
            assert repo.get("a").provider == "mock"
            assert [row.id for row in repo.list()] == ["a", "b"]

    def test_get_missing_returns_none(self, session_factory):
        with session_factory() as session:
            assert RemoteJobRepository(session).get("nope") is None

    def test_list_active_excludes_terminal(self, session_factory):
        _add_job(session_factory, "active", status=JobStatus.RUNNING.value)
        _add_job(session_factory, "done", status=JobStatus.COMPLETED.value)
        _add_job(session_factory, "dead", status=JobStatus.FAILED.value)
        with session_factory() as session:
            assert [row.id for row in RemoteJobRepository(session).list_active()] == ["active"]

    def test_transition_writes_fields_atomically(self, session_factory):
        _add_job(session_factory, "t1")
        with session_factory() as session:
            repo = RemoteJobRepository(session)
            repo.transition("t1", JobStatus.PREPARING)
            row = repo.transition(
                "t1", JobStatus.SUBMITTED, expected=JobStatus.PREPARING, external_id="ext-9"
            )
            session.commit()
        assert row.status == "submitted"
        assert row.external_id == "ext-9"

    def test_transition_rejects_invalid_lifecycle_moves(self, session_factory):
        _add_job(session_factory, "bad")
        with session_factory() as session:
            with pytest.raises(InvalidJobTransitionError):
                RemoteJobRepository(session).transition("bad", JobStatus.COMPLETED)

    def test_transition_expected_mismatch_raises(self, session_factory):
        _add_job(session_factory, "r1")
        with session_factory() as session:
            repo = RemoteJobRepository(session)
            repo.transition("r1", JobStatus.PREPARING)
            with pytest.raises(ConcurrentJobUpdateError):
                repo.transition("r1", JobStatus.SUBMITTED, expected=JobStatus.QUEUED)

    def test_transition_missing_job_raises(self, session_factory):
        with session_factory() as session:
            with pytest.raises(RemoteJobNotFoundError):
                RemoteJobRepository(session).transition("ghost", JobStatus.PREPARING)

    def test_delete(self, session_factory):
        _add_job(session_factory, "d1")
        with session_factory() as session:
            repo = RemoteJobRepository(session)
            assert repo.delete("d1") is True
            assert repo.delete("d1") is False
            session.commit()
        with session_factory() as session:
            assert RemoteJobRepository(session).get("d1") is None

    def test_job_to_dict_shape(self, session_factory):
        _add_job(session_factory, "shape")
        with session_factory() as session:
            repo = RemoteJobRepository(session)
            repo.transition("shape", JobStatus.PREPARING)
            repo.transition(
                "shape", JobStatus.SUBMITTED, expected=JobStatus.PREPARING, external_id="ext-1"
            )
            session.commit()
            row = repo.get("shape")
        job = remote_job_to_dict(row)
        assert job["id"] == "shape"
        assert job["status"] == "submitted"
        assert job["external_id"] == "ext-1"
        assert job["config"] == {"dataset_id": "ds1"}
        assert job["created_at"] and "T" in job["created_at"]


class TestConcurrentUpdates:
    def test_cas_allows_exactly_one_winner(self, session_factory):
        _add_job(session_factory, "race")
        barrier = threading.Barrier(4)
        outcomes = {"success": 0, "conflict": 0}
        lock = threading.Lock()

        def attempt():
            barrier.wait()
            try:
                with session_factory() as session:
                    RemoteJobRepository(session).transition(
                        "race", JobStatus.PREPARING, expected=JobStatus.QUEUED
                    )
                    session.commit()
                with lock:
                    outcomes["success"] += 1
            except ConcurrentJobUpdateError:
                with lock:
                    outcomes["conflict"] += 1

        threads = [threading.Thread(target=attempt) for _ in range(4)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=10)

        assert outcomes == {"success": 1, "conflict": 3}
        with session_factory() as session:
            assert RemoteJobRepository(session).get("race").status == "preparing"


class TestProviderConfigRepository:
    def test_upsert_get_list_delete(self, session_factory):
        with session_factory() as session:
            repo = ProviderConfigRepository(session)
            repo.upsert("mock", name="Mock", settings={"hardware": "mock-gpu"})
            session.commit()
        with session_factory() as session:
            repo = ProviderConfigRepository(session)
            row = repo.get("mock")
            assert row.settings == {"hardware": "mock-gpu"}
            assert row.enabled is True
            assert row.name == "Mock"
            assert [r.id for r in repo.list()] == ["mock"]
            assert repo.delete("mock") is True
            session.commit()
        with session_factory() as session:
            assert ProviderConfigRepository(session).get("mock") is None

    def test_upsert_updates_existing_row(self, session_factory):
        with session_factory() as session:
            repo = ProviderConfigRepository(session)
            repo.upsert("mock", settings={"hardware": "a"})
            repo.upsert("mock", settings={"hardware": "b"}, enabled=False)
            session.commit()
        with session_factory() as session:
            row = ProviderConfigRepository(session).get("mock")
            assert row.settings == {"hardware": "b"}
            assert row.enabled is False

    def test_upsert_without_settings_keeps_existing(self, session_factory):
        with session_factory() as session:
            repo = ProviderConfigRepository(session)
            repo.upsert("mock", settings={"hardware": "a"})
            repo.upsert("mock", name="Only rename")
            session.commit()
        with session_factory() as session:
            assert ProviderConfigRepository(session).get("mock").settings == {"hardware": "a"}

    @pytest.mark.parametrize(
        "key", ["token", "api_key", "password", "secret", "apikey", "credentials", "Token"]
    )
    def test_credential_keys_are_rejected(self, session_factory, key):
        with session_factory() as session:
            with pytest.raises(ProviderConfigCredentialError, match=key):
                ProviderConfigRepository(session).upsert("mock", settings={key: "hunter2"})

    def test_non_credential_settings_are_accepted(self, session_factory):
        with session_factory() as session:
            ProviderConfigRepository(session).upsert(
                "mock", settings={"hardware": "gpu", "region": "eu", "max_jobs": 2}
            )
            session.commit()
        with session_factory() as session:
            row = ProviderConfigRepository(session).get("mock")
            assert row.settings["hardware"] == "gpu"
