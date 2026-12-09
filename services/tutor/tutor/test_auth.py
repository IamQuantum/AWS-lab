import base64
import hashlib
import hmac
import json
import time

import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from tutor.auth import current_user
from tutor.testing import PUBLIC_PEM, local_lookup, make_token, test_settings

app = FastAPI()
app.state.settings = test_settings()
app.state.key_lookup = local_lookup


@app.post("/whoami")
def whoami(sub: str = Depends(current_user)) -> dict[str, str]:
    return {"sub": sub}


client = TestClient(app)
SIGN_IN_AGAIN = {"detail": {"error": "sign_in_required", "message": "Sign in again to use the tutor."}}


def call(token: str | None = None, **kwargs):
    headers = {"Authorization": f"Bearer {token}"} if token is not None else {}
    return client.post("/whoami", headers=headers, **kwargs)


def test_a_valid_token_gives_its_sub():
    r = call(make_token())
    assert (r.status_code, r.json()) == (200, {"sub": "user_123"})


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def hs256_with_public_key() -> str:
    # The classic confusion attack: sign with HMAC, using the public key as the shared secret.
    head = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = b64(json.dumps({"iss": "https://issuer.example", "aud": "aws-lab", "sub": "attacker", "exp": int(time.time()) + 300}).encode())
    sig = hmac.new(PUBLIC_PEM, f"{head}.{body}".encode(), hashlib.sha256).digest()
    return f"{head}.{body}.{b64(sig)}"


def unsigned() -> str:
    head = b64(json.dumps({"alg": "none", "typ": "JWT"}).encode())
    body = b64(json.dumps({"iss": "https://issuer.example", "aud": "aws-lab", "sub": "attacker", "exp": int(time.time()) + 300}).encode())
    return f"{head}.{body}."


@pytest.mark.parametrize("token", [
    pytest.param(unsigned(), id="alg none"),
    pytest.param(hs256_with_public_key(), id="HS256 signed with the public key"),
    pytest.param(make_token(key=rsa.generate_private_key(public_exponent=65537, key_size=2048)), id="signed by someone else"),
    pytest.param(make_token(exp=int(time.time()) - 10), id="expired"),
    pytest.param(make_token(nbf=int(time.time()) + 600), id="not valid yet"),
    pytest.param(make_token(iss="https://evil.example"), id="wrong issuer"),
    pytest.param(make_token(aud="another-app"), id="wrong audience"),
    pytest.param(make_token(drop=("sub",)), id="no sub"),
    pytest.param(make_token(drop=("exp",)), id="no expiry"),
    pytest.param(make_token(drop=("aud",)), id="no audience"),
    pytest.param("not-a-token", id="garbage"),
    pytest.param("", id="empty"),
])
def test_a_bad_token_is_401_with_one_plain_message(token):
    r = call(token)
    assert (r.status_code, r.json()) == (401, SIGN_IN_AGAIN)
    assert r.headers["www-authenticate"] == "Bearer"


def test_no_header_or_the_wrong_scheme_or_a_query_string_token_is_401():
    good = make_token()
    assert call().status_code == 401
    assert client.post("/whoami", headers={"Authorization": f"Basic {good}"}).status_code == 401
    assert client.post(f"/whoami?token={good}").status_code == 401


def test_a_failing_key_lookup_is_401_not_a_crash():
    def broken(token: str):
        raise RuntimeError("provider down")
    app.state.key_lookup = broken
    try:
        assert call(make_token()).status_code == 401
    finally:
        app.state.key_lookup = local_lookup


def test_the_token_never_reaches_the_logs(caplog):
    token = make_token(iss="https://evil.example")
    with caplog.at_level("DEBUG"):
        call(token)
    assert token not in caplog.text
