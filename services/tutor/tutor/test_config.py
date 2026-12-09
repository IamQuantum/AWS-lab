from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from tutor.config import Settings
from tutor.prices import PRICES, cost

AUTH = {"AUTH_ISSUER": "https://issuer.example", "AUTH_AUDIENCE": "aws-lab", "AUTH_JWKS_URL": "https://issuer.example/jwks", "ALLOWED_ORIGIN": "http://localhost:5173"}


@pytest.fixture
def env(monkeypatch):
    for k in ["TUTOR_MODEL", "TUTOR_ALLOW_UNSCOPED", *AUTH]:
        monkeypatch.delenv(k, raising=False)
    for k, v in AUTH.items():
        monkeypatch.setenv(k, v)
    return monkeypatch


def test_reads_the_environment_with_the_documented_defaults(env):
    s = Settings()
    assert (s.auth_issuer, s.auth_audience, s.allowed_origin) == ("https://issuer.example", "aws-lab", "http://localhost:5173")
    assert s.tutor_model == "claude-sonnet-5-5"
    assert s.tutor_allow_unscoped is False
    assert (s.max_body_bytes, s.max_output_tokens) == (131072, 1024)
    assert (s.user_requests_per_hour, s.ip_requests_per_hour) == (20, 60)
    assert (s.user_daily_spend_usd, s.global_daily_spend_usd) == (0.50, 5.00)


def test_a_missing_auth_setting_fails_and_names_it(env):
    env.delenv("AUTH_ISSUER")
    with pytest.raises(ValidationError, match="auth_issuer"):
        Settings()


def test_an_unpriced_model_fails_so_spend_can_always_be_capped(env):
    env.setenv("TUTOR_MODEL", "claude-sonnet-5-5-20260101")
    with pytest.raises(ValidationError, match="TUTOR_MODEL"):
        Settings()


def test_the_api_key_is_not_a_setting(env):
    env.setenv("ANTHROPIC_API_KEY", "sk-ant-secret")
    assert "sk-ant-secret" not in repr(Settings().model_dump())


def usage(**counts):
    return SimpleNamespace(**counts)


def test_cost_counts_input_output_and_cache_at_their_rates():
    # Sonnet 5.5: $2 in, $10 out per million; cache write 1.25x input, cache read 0.1x input.
    u = usage(input_tokens=1_000_000, output_tokens=100_000, cache_creation_input_tokens=1_000_000, cache_read_input_tokens=1_000_000)
    assert cost("claude-sonnet-5-5", u) == pytest.approx(2 + 1 + 2.5 + 0.2)


def test_missing_counts_are_zero_and_an_unknown_model_pays_the_highest_price():
    assert cost("claude-haiku-5-5", usage(input_tokens=1_000_000)) == pytest.approx(0.10)
    top = max(p.output for p in PRICES.values())
    assert cost("claude-something-new", usage(output_tokens=1_000_000)) == pytest.approx(top)
