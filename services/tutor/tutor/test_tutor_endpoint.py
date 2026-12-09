import json

import anthropic
import httpx
import pytest
from fastapi.testclient import TestClient

from tutor.fake_claude import FakeClaude
from tutor.main import create_app
from tutor.test_limits import Clock
from tutor.test_models import VALID, with_
from tutor.testing import local_lookup, make_token, test_settings


@pytest.fixture
def fake() -> FakeClaude:
    return FakeClaude()


def make(fake, **settings):
    app = create_app(test_settings(**settings), client=fake, key_lookup=local_lookup, now=Clock())
    return app, TestClient(app)


def post(client, body=VALID, token: str | None = "default", **headers):
    if token == "default":
        token = make_token()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = body if isinstance(body, (bytes, str)) else json.dumps(body)
    return client.post("/tutor", content=data, headers={"Content-Type": "application/json", **headers})


def test_the_happy_path_returns_the_reply(fake):
    _, client = make(fake)
    r = post(client)
    assert r.status_code == 200
    assert r.json() == {"reply": "What does the role's trust policy say?", "suggestedFollowups": ["How do I read a trust policy?"]}
    assert len(fake.calls) == 1


def test_1_a_body_over_the_limit_is_413_before_the_token_is_even_read(fake):
    _, client = make(fake, max_body_bytes=1000)
    r = post(client, body=with_(messages=[{"role": "user", "content": "x" * 2000}]), token="not-a-token")
    assert (r.status_code, r.json()["error"]) == (413, "too_large")
    assert fake.calls == []


def test_2_no_valid_token_is_401_before_the_body_is_judged(fake):
    _, client = make(fake)
    r = post(client, body=b"{not json", token=None)
    assert (r.status_code, r.json()) == (401, {"error": "sign_in_required", "message": "Sign in again to use the tutor."})
    assert r.headers["www-authenticate"] == "Bearer"


def test_3_an_invalid_body_is_422_and_counts_against_no_limit(fake):
    app, client = make(fake)
    r = post(client, body={**VALID, "user_id": "someone-else"})
    assert (r.status_code, r.json()["error"]) == (422, "invalid_request")
    assert "someone-else" not in r.text
    assert app.state.limits.tracked() == 0 and fake.calls == []


def test_3_no_lab_is_400_unless_unscoped_questions_are_allowed(fake):
    _, client = make(fake)
    r = post(client, body=with_(lab=None))
    assert (r.status_code, r.json()["error"]) == (400, "lab_required")
    _, open_client = make(fake, tutor_allow_unscoped=True)
    assert post(open_client, body=with_(lab=None)).status_code == 200


def test_4_too_many_requests_is_429_with_retry_after_and_no_spend(fake):
    app, client = make(fake, user_requests_per_hour=1)
    assert post(client).status_code == 200
    r = post(client)
    assert (r.status_code, r.json()["error"]) == (429, "rate_limited")
    assert int(r.headers["retry-after"]) > 0
    assert len(fake.calls) == 1


def test_5_a_spent_daily_budget_is_503_and_claude_is_not_called(fake):
    _, client = make(fake, user_daily_spend_usd=0.001)
    r = post(client)
    assert (r.status_code, r.json()["error"]) == (503, "daily_limit")
    assert "Labs and hints still work." in r.json()["message"]
    assert fake.calls == []


REQ = httpx.Request("POST", "https://api.anthropic.com/v1/messages")


def status_error(cls, code):
    return cls(message="boom", response=httpx.Response(code, request=REQ), body=None)


@pytest.mark.parametrize("error", [
    pytest.param(anthropic.APITimeoutError(request=REQ), id="timeout"),
    pytest.param(anthropic.APIConnectionError(request=REQ), id="connection"),
    pytest.param(status_error(anthropic.RateLimitError, 429), id="429"),
    pytest.param(status_error(anthropic.InternalServerError, 500), id="500"),
])
def test_6_claude_failing_is_a_friendly_503_and_the_reservation_is_returned(fake, error):
    app, client = make(fake)
    fake.next = error
    r = post(client)
    assert (r.status_code, r.json()["error"]) == (503, "tutor_unavailable")
    assert "boom" not in r.text
    assert app.state.limits.spent_today("user_123") == 0


def test_7_the_real_cost_is_what_counts_against_the_cap(fake):
    app, client = make(fake)
    post(client)
    # FakeClaude reports 1200 in, 150 out, 900 cache read on Sonnet 5.5.
    assert app.state.limits.spent_today("user_123") == pytest.approx((1200 * 2 + 150 * 10 + 900 * 2 * 0.1) / 1_000_000)


def test_logs_hold_no_token_no_message_and_no_state(fake, caplog):
    _, client = make(fake)
    token = make_token()
    with caplog.at_level("DEBUG"):
        post(client, token=token)
    assert caplog.text  # something is logged...
    for secret in [token, "Why can't my role read the bucket?", "bucket:reports", "What does the role's trust policy say?"]:
        assert secret not in caplog.text  # ...but none of this
    assert "req_test" in caplog.text
