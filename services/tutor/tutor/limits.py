"""Rate limits and daily spend caps, in memory.

shortcut: counters live in one process; upgrade to a shared store (spec 6.6) before running more than one instance
"""

import threading
from collections import deque
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta

from tutor.config import Settings

HOUR = timedelta(hours=1)


class Reservation:
    """Money set aside for one Claude call. Settle it exactly once: with the real cost, or 0 if the call failed."""

    def __init__(self, limits: "Limits", sub: str, amount: float, day: date) -> None:
        self._limits, self.sub, self.amount, self.day, self._settled = limits, sub, amount, day, False

    def settle(self, actual: float) -> None:
        if self._settled:
            raise RuntimeError("a reservation is settled once")
        self._settled = True
        self._limits._settle(self, actual)


class Limits:
    def __init__(self, settings: Settings, now: Callable[[], datetime] = lambda: datetime.now(UTC)) -> None:
        self._s, self._now = settings, now
        self._lock = threading.Lock()
        self._hits: dict[tuple[str, str], deque[datetime]] = {}
        self._day = now().date()
        self._spent: dict[str, float] = {}
        self._total = 0.0

    def allow_request(self, sub: str, ip: str) -> float | None:
        """None if this request may go ahead (and it is counted); otherwise the seconds until it could."""
        with self._lock:
            now = self._now()
            self._forget_before(now - HOUR)
            waits = [
                (hits[0] + HOUR - now).total_seconds()
                for key, cap in ((("user", sub), self._s.user_requests_per_hour), (("ip", ip), self._s.ip_requests_per_hour))
                if len(hits := self._hits.get(key, deque())) >= cap
            ]
            if waits:
                return max(waits)
            for key in (("user", sub), ("ip", ip)):
                self._hits.setdefault(key, deque()).append(now)
            return None

    def reserve(self, sub: str, amount: float) -> Reservation | None:
        """Set aside the most a call could cost, or None if that would cross the user's or the service's cap for today (UTC)."""
        with self._lock:
            self._roll_day()
            spent = self._spent.get(sub, 0.0)
            if spent + amount > self._s.user_daily_spend_usd or self._total + amount > self._s.global_daily_spend_usd:
                return None
            self._spent[sub] = spent + amount
            self._total += amount
            return Reservation(self, sub, amount, self._day)

    def _settle(self, r: Reservation, actual: float) -> None:
        with self._lock:
            self._roll_day()
            if r.day != self._day:
                return  # yesterday's call: today starts clean
            change = actual - r.amount
            self._spent[r.sub] = self._spent.get(r.sub, 0.0) + change
            self._total += change

    def spent_today(self, sub: str) -> float:
        with self._lock:
            self._roll_day()
            return self._spent.get(sub, 0.0)

    def tracked(self) -> int:
        """How many users and addresses are being counted (for tests: memory must not only grow)."""
        return len(self._hits)

    def _roll_day(self) -> None:
        today = self._now().date()
        if today != self._day:
            self._day, self._spent, self._total = today, {}, 0.0

    def _forget_before(self, cutoff: datetime) -> None:
        for key in list(self._hits):
            hits = self._hits[key]
            while hits and hits[0] <= cutoff:
                hits.popleft()
            if not hits:
                del self._hits[key]
