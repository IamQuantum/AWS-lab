"""The tutor service's HTTP surface."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from tutor.config import Settings


def create_app(settings: Settings) -> FastAPI:
    app = FastAPI(title="AWS Lab tutor")
    # Spec 6.6: only the web app may call the tutor from a browser.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.allowed_origin],
        allow_methods=["POST"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app
