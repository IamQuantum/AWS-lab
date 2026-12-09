"""Settings, all from the environment. The Anthropic API key is deliberately not one: the SDK reads it itself."""

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings

from tutor.prices import PRICES


class Settings(BaseSettings):
    tutor_model: str = "claude-sonnet-5-5"
    auth_issuer: str
    auth_audience: str
    auth_jwks_url: str
    allowed_origin: str
    tutor_allow_unscoped: bool = False
    max_body_bytes: int = 131072
    max_output_tokens: int = 1024
    user_requests_per_hour: int = 20
    ip_requests_per_hour: int = 60
    user_daily_spend_usd: float = 0.50
    global_daily_spend_usd: float = 5.00

    @field_validator("tutor_model")
    @classmethod
    def priced(cls, model: str) -> str:
        if model not in PRICES:
            raise ValueError(f"TUTOR_MODEL {model!r} has no price, so its spend cannot be capped. Use one of {sorted(PRICES)}.")
        return model


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # required values come from the environment
