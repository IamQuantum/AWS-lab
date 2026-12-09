from datetime import UTC, datetime, timedelta

import pytest

from tutor.limits import Limits
from tutor.testing import test_settings


class Clock:
    def __init__(self) -> None:
        self.t = datetime(2026, 12, 9, 22, 0, tzinfo=UTC)

    def __call__(self) -> datetime:
        return self.t

    def advance(self, **kw) -> None:
        self.t += timedelta(**kw)


@pytest.fixture
def clock() -> Clock:
    return Clock()


def limits(clock, **overrides) -> Limits:
    return Limits(test_settings(**overrides), now=clock)


def test_the_21st_request_in_an_hour_waits_until_the_oldest_drops_off(clock):
    lim = limits(clock)
    for i in range(20):
        assert lim.allow_request("u1", "1.1.1.1") is None
        clock.advance(minutes=1)
    assert lim.allow_request("u1", "1.1.1.1") == pytest.approx(40 * 60)  # the first one is 20 minutes old
    clock.advance(minutes=40)
    assert lim.allow_request("u1", "1.1.1.1") is None


def test_a_refused_request_does_not_count(clock):
    lim = limits(clock, user_requests_per_hour=1)
    assert lim.allow_request("u1", "ip") is None
    for _ in range(5):
        assert lim.allow_request("u1", "ip") is not None
    clock.advance(hours=1)
    assert lim.allow_request("u1", "ip") is None


def test_the_ip_limit_is_separate_and_catches_many_users_on_one_address(clock):
    lim = limits(clock, user_requests_per_hour=5, ip_requests_per_hour=3)
    assert [lim.allow_request(f"u{i}", "9.9.9.9") for i in range(3)] == [None, None, None]
    assert lim.allow_request("u4", "9.9.9.9") is not None
    assert lim.allow_request("u4", "8.8.8.8") is None


def test_reservations_add_up_and_the_one_crossing_the_user_cap_is_refused(clock):
    lim = limits(clock, user_daily_spend_usd=0.50)
    assert lim.reserve("u1", 0.20) and lim.reserve("u1", 0.20)
    assert lim.reserve("u1", 0.20) is None
    assert lim.reserve("u2", 0.20) is not None  # caps are per user


def test_the_global_cap_holds_across_users(clock):
    lim = limits(clock, user_daily_spend_usd=1.00, global_daily_spend_usd=1.00)
    assert lim.reserve("u1", 0.60) is not None
    assert lim.reserve("u2", 0.60) is None


def test_settling_at_the_real_cost_frees_room_and_a_failure_frees_all_of_it(clock):
    lim = limits(clock, user_daily_spend_usd=0.50)
    r = lim.reserve("u1", 0.40)
    assert lim.reserve("u1", 0.20) is None
    r.settle(0.05)
    assert lim.reserve("u1", 0.20) is not None
    failed = lim.reserve("u1", 0.20)
    failed.settle(0)
    assert lim.spent_today("u1") == pytest.approx(0.25)


def test_settling_twice_is_refused(clock):
    r = limits(clock).reserve("u1", 0.10)
    r.settle(0.01)
    with pytest.raises(RuntimeError):
        r.settle(0.01)


def test_a_new_utc_day_starts_empty_and_yesterdays_settlement_does_not_leak_in(clock):
    lim = limits(clock, user_daily_spend_usd=0.50)
    late = lim.reserve("u1", 0.50)
    assert lim.reserve("u1", 0.01) is None
    clock.advance(hours=2)  # 00:00 UTC on the 10th
    assert lim.reserve("u1", 0.40) is not None
    late.settle(0.30)
    assert lim.spent_today("u1") == pytest.approx(0.40)


def test_ten_reservations_at_once_let_through_only_what_fits(clock):
    lim = limits(clock, user_daily_spend_usd=0.50)
    granted = [lim.reserve("u1", 0.12) for _ in range(10)]
    assert sum(r is not None for r in granted) == 4


def test_old_entries_are_dropped_so_memory_does_not_grow(clock):
    lim = limits(clock)
    for i in range(1000):
        lim.allow_request(f"user-{i}", f"ip-{i}")
    clock.advance(hours=2)
    lim.allow_request("someone", "ip")
    assert lim.tracked() <= 2
