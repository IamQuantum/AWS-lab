"""Test helpers: a local key pair standing in for the sign-in provider, and tokens signed with it."""

import time
from typing import Any

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from tutor.config import Settings

ISSUER = "https://issuer.example"
AUDIENCE = "aws-lab"
PRIVATE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PUBLIC_KEY = PRIVATE_KEY.public_key()
PUBLIC_PEM = PUBLIC_KEY.public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)


def test_settings(**overrides: Any) -> Settings:
    base = {"auth_issuer": ISSUER, "auth_audience": AUDIENCE, "auth_jwks_url": f"{ISSUER}/jwks", "allowed_origin": "http://localhost:5173"}
    return Settings(**{**base, **overrides})


test_settings.__test__ = False  # type: ignore[attr-defined]  # a helper, not a pytest test


def make_token(key: Any = PRIVATE_KEY, algorithm: str = "RS256", drop: tuple[str, ...] = (), **claims: Any) -> str:
    now = int(time.time())
    payload = {"iss": ISSUER, "aud": AUDIENCE, "sub": "user_123", "iat": now, "exp": now + 300, **claims}
    for name in drop:
        payload.pop(name, None)
    return jwt.encode(payload, key, algorithm=algorithm)


def local_lookup(token: str) -> Any:
    """Stands in for the provider's published keys."""
    return PUBLIC_KEY
