"""Job lifecycle state machine: explicit, validated transitions."""

from __future__ import annotations

import pytest

from src.remote.lifecycle import (
    TERMINAL_STATUSES,
    VALID_TRANSITIONS,
    InvalidJobTransitionError,
    JobStatus,
    is_terminal,
    validate_transition,
)


class TestLifecycle:
    def test_documented_states_exist(self):
        assert {status.value for status in JobStatus} == {
            "queued",
            "preparing",
            "submitted",
            "running",
            "finalizing",
            "completed",
            "failed",
            "cancelled",
            "timed_out",
        }

    def test_every_state_declares_its_transitions(self):
        assert set(VALID_TRANSITIONS) == set(JobStatus)

    def test_valid_transitions_pass(self):
        for current, targets in VALID_TRANSITIONS.items():
            for target in targets:
                assert validate_transition(current, target) is None

    def test_terminal_states_are_sinks(self):
        for status in TERMINAL_STATUSES:
            assert VALID_TRANSITIONS[status] == frozenset()
            assert is_terminal(status)
        assert not is_terminal(JobStatus.RUNNING)

    def test_full_happy_path_is_valid(self):
        path = [
            JobStatus.QUEUED,
            JobStatus.PREPARING,
            JobStatus.SUBMITTED,
            JobStatus.RUNNING,
            JobStatus.FINALIZING,
            JobStatus.COMPLETED,
        ]
        for current, target in zip(path, path[1:]):
            validate_transition(current, target)

    def test_provider_may_skip_running(self):
        validate_transition(JobStatus.SUBMITTED, JobStatus.FINALIZING)

    @pytest.mark.parametrize(
        "current,target",
        [
            (JobStatus.COMPLETED, JobStatus.RUNNING),
            (JobStatus.QUEUED, JobStatus.COMPLETED),
            (JobStatus.FAILED, JobStatus.QUEUED),
            (JobStatus.RUNNING, JobStatus.QUEUED),
            (JobStatus.PREPARING, JobStatus.RUNNING),
            (JobStatus.TIMED_OUT, JobStatus.FAILED),
            (JobStatus.CANCELLED, JobStatus.CANCELLED),
        ],
    )
    def test_invalid_transitions_raise(self, current, target):
        with pytest.raises(InvalidJobTransitionError):
            validate_transition(current, target)

    def test_error_message_names_both_states(self):
        with pytest.raises(InvalidJobTransitionError, match="completed -> running"):
            validate_transition(JobStatus.COMPLETED, JobStatus.RUNNING)

    def test_string_statuses_are_coerced(self):
        assert is_terminal("completed")
        assert not is_terminal("running")
        validate_transition("queued", "preparing")
