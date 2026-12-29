"""A small sliding-window rate limiter for the sign-in and sign-up routes.

State lives in this process's memory. That is enough for one API process (local runs and a
single small server). Running several processes would need a shared store such as Redis,
because each process would otherwise keep its own count.
"""

import math
import threading
import time
from collections import deque
from collections.abc import Callable

from fastapi import Request, status

from app.errors import AppError


class RateLimiter:
    def __init__(
        self, limit: int, window_seconds: float, clock: Callable[[], float] = time.monotonic
    ):
        self.limit = limit
        self.window = window_seconds
        self._clock = clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def hit(self, key: str) -> float | None:
        """Records one attempt. Returns None if it's allowed, or the seconds to wait if not."""
        now = self._clock()
        with self._lock:
            hits = self._hits.setdefault(key, deque())
            while hits and hits[0] <= now - self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                return hits[0] + self.window - now
            hits.append(now)
            if len(self._hits) > 10_000:
                self._forget_idle(now)
            return None

    def _forget_idle(self, now: float) -> None:
        """Drops keys with no recent attempts, so memory can't grow without limit."""
        for key in [k for k, h in self._hits.items() if not h or h[-1] <= now - self.window]:
            del self._hits[key]

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


def client_ip(request: Request) -> str:
    # Behind a reverse proxy, run uvicorn with --proxy-headers so this is the real client.
    return request.client.host if request.client else "unknown"


def too_many_attempts(retry_after: float) -> AppError:
    seconds = max(1, math.ceil(retry_after))
    wait = f"{seconds} seconds" if seconds < 120 else f"{math.ceil(seconds / 60)} minutes"
    return AppError(
        status.HTTP_429_TOO_MANY_REQUESTS,
        "too_many_attempts",
        f"Too many attempts. Try again in {wait}.",
        headers={"Retry-After": str(seconds)},
    )


def check(limiter: RateLimiter, key: str) -> None:
    retry_after = limiter.hit(key)
    if retry_after is not None:
        raise too_many_attempts(retry_after)
