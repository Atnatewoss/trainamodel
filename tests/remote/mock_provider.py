"""Scriptable mock provider for remote orchestration tests."""

from __future__ import annotations

import json
from pathlib import Path

from src.remote.lifecycle import JobStatus
from src.remote.provider import PROVIDER_OPERATIONS, RemoteExecutionProvider


class MockProvider(RemoteExecutionProvider):
    """Records every call and can be told to fail or stall.

    - statuses: sequence returned by get_status(); the last value repeats
    - fail_at: operation name that should raise
    - capabilities: subset of PROVIDER_OPERATIONS this instance claims
    - prepare_gate: when set, prepare() blocks until the event is set
      (lets tests cancel while a job is mid-preparation)
    - omit_metadata: retrieve_artifacts skips metadata.json
    """

    name = "mock"
    capabilities = frozenset(PROVIDER_OPERATIONS)

    def __init__(
        self,
        *,
        statuses=None,
        fail_at=None,
        external_id="mock-ext-1",
        logs="mock log line\n",
        metadata=None,
        capabilities=None,
        prepare_gate=None,
        omit_metadata=False,
    ):
        self.statuses = list(statuses) if statuses is not None else ["running", "completed"]
        self.fail_at = fail_at
        self.external_id = external_id
        self.logs = logs
        self.metadata = metadata
        self.prepare_gate = prepare_gate
        self.omit_metadata = omit_metadata
        if capabilities is not None:
            self.capabilities = frozenset(capabilities)
        self.validated_configs: list[dict] = []
        self.prepared: list[str] = []
        self.submitted: list[tuple[str, dict]] = []
        self.cancelled: list[str] = []
        self.retrieved: list[tuple[str, Path]] = []

    def _maybe_fail(self, operation: str):
        if self.fail_at == operation:
            raise RuntimeError(f"mock failure in {operation}")

    def validate_config(self, config: dict) -> dict:
        self.validated_configs.append(dict(config))
        return dict(config)

    def list_hardware(self) -> list[dict]:
        return [{"name": "mock-cpu"}, {"name": "mock-gpu"}]

    def prepare(self, job) -> dict:
        self._maybe_fail("prepare")
        if self.prepare_gate is not None:
            self.prepare_gate.wait(timeout=10)
        self.prepared.append(job.id)
        return {"workload": f"mock-{job.id}"}

    def submit(self, job, workload: dict) -> str:
        self._maybe_fail("submit")
        self.submitted.append((job.id, workload))
        return self.external_id

    def get_status(self, job) -> JobStatus:
        self._maybe_fail("get_status")
        if len(self.statuses) > 1:
            return JobStatus(self.statuses.pop(0))
        return JobStatus(self.statuses[0])

    def get_logs(self, job) -> str:
        return self.logs

    def cancel(self, job) -> None:
        self._maybe_fail("cancel")
        self.cancelled.append(job.id)

    def retrieve_artifacts(self, job, destination: Path) -> Path:
        self._maybe_fail("retrieve_artifacts")
        self.retrieved.append((job.id, destination))
        destination.mkdir(parents=True, exist_ok=True)
        (destination / "model.pt").write_bytes(b"\x00MOCK-WEIGHTS")
        if not self.omit_metadata:
            metadata = self.metadata or {
                "dataset_id": (job.config or {}).get("dataset_id"),
                "dataset_name": (job.config or {}).get("dataset", {}).get("name") or "mock",
                "task_type": "classification",
                "model_class": "MockModel",
                "epochs": (job.config or {}).get("epochs"),
                "created_at": "2026-01-01T00:00:00",
            }
            (destination / "metadata.json").write_text(json.dumps(metadata, indent=2))
        return destination
