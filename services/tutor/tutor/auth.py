"""Spec 6.6: every request carries a sign-in token; the user is the token's `sub`, never anything in the body."""

from collections.abc import Callable
from typing import Any

import jwt
from fastapi import HTTPException, Request

from tutor.config import Settings

# Token -> the provider's public key that signed it.
KeyLookup = Callable[[str], Any]

SIGN_IN_AGAIN = HTTPException(
    status_code=401,
    detail={"error": "sign_in_required", "message": "Sign in again to use the tutor."},
    headers={"WWW-Authenticate": "Bearer"},
)


def jwks_lookup(settings: Settings) -> KeyLookup:
    """The provider's published keys; PyJWKClient fetches them once and caches them."""
    client = jwt.PyJWKClient(settings.auth_jwks_url)
    return lambda token: client.get_signing_key_from_jwt(token).key


def verify(token: str, settings: Settings, lookup: KeyLookup) -> str:
    """The token's `sub`, or SIGN_IN_AGAIN. One message for every failure: the reason helps an attacker, not a learner."""
    try:
        claims = jwt.decode(
            token,
            lookup(token),
            algorithms=["RS256"],  # one algorithm only: no "none", no HMAC with the public key as the secret
            issuer=settings.auth_issuer,
            audience=settings.auth_audience,
            options={"require": ["exp", "iss", "aud", "sub"]},
        )
    except Exception:  # noqa: BLE001  # any failure, including the key lookup, is "not signed in"; never log the token
        raise SIGN_IN_AGAIN from None
    sub = claims["sub"]
    if not isinstance(sub, str) or not sub:
        raise SIGN_IN_AGAIN
    return sub


def current_user(request: Request) -> str:
    """FastAPI dependency. Only the Authorization header counts: not a cookie, the query string or the body."""
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise SIGN_IN_AGAIN
    return verify(token.strip(), request.app.state.settings, request.app.state.key_lookup)
