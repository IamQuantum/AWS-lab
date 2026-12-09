"""The tutor service's HTTP surface. Run with: uvicorn tutor.main:create_app --factory"""

import logging
import math
from collections.abc import Callable
from datetime import datetime
from typing import Any

import anthropic
from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from tutor.auth import KeyLookup, current_user, jwks_lookup
from tutor.claude import ask_claude, make_client
from tutor.config import Settings, get_settings
from tutor.limits import Limits
from tutor.models import TutorRequest
from tutor.prices import PRICES, cost
from tutor.prompt import SYSTEM_PROMPT

log = logging.getLogger("tutor")
STILL_WORKS = "Labs and hints still work."


def error(status: int, code: str, message: str, headers: dict[str, str] | None = None) -> JSONResponse:
    return JSONResponse({"error": code, "message": message}, status_code=status, headers=headers)


def worst_case(settings: Settings, body_bytes: int) -> float:
    """The most this call could cost: every byte a token (generous), plus the longest reply allowed."""
    price = PRICES[settings.tutor_model]
    tokens_in = body_bytes + len(SYSTEM_PROMPT)
    return (tokens_in * price.input + settings.max_output_tokens * price.output) / 1_000_000


def create_app(
    settings: Settings | None = None,
    client: Any = None,
    key_lookup: KeyLookup | None = None,
    now: Callable[[], datetime] | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    app = FastAPI(title="AWS Lab tutor")
    app.state.settings = settings
    app.state.key_lookup = key_lookup or jwks_lookup(settings)
    app.state.limits = Limits(settings, now) if now else Limits(settings)
    app.state.client = client  # made on first use, so the service starts without network access
    # Spec 6.6: only the web app may call the tutor from a browser.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.allowed_origin],
        allow_methods=["POST"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.exception_handler(HTTPException)
    async def flat_errors(_: Request, exc: HTTPException) -> JSONResponse:
        # One error shape for the web app: {"error", "message"}.
        body = exc.detail if isinstance(exc.detail, dict) else {"error": "http_error", "message": str(exc.detail)}
        return JSONResponse(body, status_code=exc.status_code, headers=exc.headers)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/tutor")
    async def tutor(request: Request) -> JSONResponse:
        s: Settings = request.app.state.settings
        limits: Limits = request.app.state.limits

        # 1. Size, before anything is parsed.
        declared = request.headers.get("content-length", "")
        if declared.isdigit() and int(declared) > s.max_body_bytes:
            return error(413, "too_large", "That request is too large for the tutor.")
        body = b""
        async for chunk in request.stream():
            body += chunk
            if len(body) > s.max_body_bytes:
                return error(413, "too_large", "That request is too large for the tutor.")

        # 2. Who is asking: from the token only.
        sub = current_user(request)

        # 3. What they are asking.
        try:
            req = TutorRequest.model_validate_json(body)
        except ValidationError:
            return error(422, "invalid_request", "The tutor could not read that request.")
        if req.lab is None and not s.tutor_allow_unscoped:
            return error(400, "lab_required", "The tutor helps inside a lab. Open a lab to ask it something.")

        # 4. How often.
        # shortcut: the caller's address is the direct peer; read X-Forwarded-For once the service sits behind a proxy (phase 6)
        wait = limits.allow_request(sub, request.client.host if request.client else "unknown")
        if wait is not None:
            minutes = max(1, math.ceil(wait / 60))
            return error(429, "rate_limited", f"You've asked the tutor a lot this hour. Try again in {minutes} min. {STILL_WORKS}",
                         headers={"Retry-After": str(math.ceil(wait))})

        # 5. How much.
        reservation = limits.reserve(sub, worst_case(s, len(body)))
        if reservation is None:
            return error(503, "daily_limit", f"The tutor has reached today's limit. {STILL_WORKS}")

        # 6. Ask Claude; whatever happens, the reservation is settled exactly once.
        try:
            if request.app.state.client is None:
                request.app.state.client = make_client()
            answer = await run_in_threadpool(ask_claude, request.app.state.client, s, req)
        except anthropic.APIError as e:
            reservation.settle(0)
            log.warning("tutor status=503 error=%s", type(e).__name__)  # the class only: messages can echo the request
            return error(503, "tutor_unavailable", f"The tutor is unavailable right now. {STILL_WORKS}")
        except BaseException:
            reservation.settle(0)
            raise
        reservation.settle(cost(answer.model, answer.usage))
        u = answer.usage
        log.info("tutor status=200 model=%s in=%s out=%s cache_read=%s request_id=%s", answer.model,
                 getattr(u, "input_tokens", None), getattr(u, "output_tokens", None),
                 getattr(u, "cache_read_input_tokens", None), answer.request_id)
        return JSONResponse(answer.reply.model_dump())

    return app
