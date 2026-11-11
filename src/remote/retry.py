"""Bounded retry helpers for remote providers."""

from __future__ import annotations

import time
from typing import Callable, TypeVar

T = TypeVar("T")


def bounded_backoff(attempt: int, base: float = 1.0, cap: float = 60.0) -> float:
    return min(cap, base * (2 ** max(0, attempt - 1)))


def retry(callable_: Callable[[], T], *, max_attempts: int = 3, base: float = 1.0) -> T:
    last = None
    for attempt in range(1, max_attempts + 1):
        try:
            return callable_()
        except Exception as exc:  # noqa: BLE001
            last = exc
            if attempt == max_attempts:
                raise
            time.sleep(bounded_backoff(attempt, base=base))
    raise last  # type: ignore[misc]
