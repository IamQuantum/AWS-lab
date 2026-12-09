from fastapi.testclient import TestClient

from tutor.config import Settings
from tutor.main import create_app

SETTINGS = Settings(auth_issuer="https://issuer.example", auth_audience="aws-lab", auth_jwks_url="https://issuer.example/jwks", allowed_origin="http://localhost:5173")
client = TestClient(create_app(SETTINGS))


def test_health():
    r = client.get("/health")
    assert (r.status_code, r.json()) == (200, {"status": "ok"})


def preflight(origin: str):
    return client.options("/tutor", headers={"Origin": origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type"})


def test_cors_allows_only_the_web_app():
    assert preflight("http://localhost:5173").headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert "access-control-allow-origin" not in preflight("https://evil.example").headers
