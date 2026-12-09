"""One call to Claude per tutor request. SDK errors are left to the endpoint, which turns them into a friendly 503."""

import json
from dataclasses import dataclass
from typing import Any

import anthropic
from pydantic import ValidationError

from tutor.config import Settings
from tutor.models import TutorReply, TutorRequest
from tutor.prompt import SYSTEM_PROMPT, build_messages

CANNOT_HELP = "I can't help with that one. Try asking about the lab in a different way."
# Models whose declined replies the API can retry on a fallback model (claude-api skill, 2026-11).
SERVER_FALLBACKS = {"claude-sonnet-5-5", "claude-opus-5-5"}
REPLY_SCHEMA = {
    "type": "object",
    "properties": {"reply": {"type": "string"}, "suggestedFollowups": {"type": "array", "items": {"type": "string"}}},
    "required": ["reply", "suggestedFollowups"],
    "additionalProperties": False,
}


@dataclass
class Answer:
    reply: TutorReply
    usage: Any  # the API's token counts, for the spend cap; also present when the reply could not be used
    model: str
    request_id: str | None


def make_client() -> anthropic.Anthropic:
    # The SDK reads ANTHROPIC_API_KEY itself and retries what can be retried.
    return anthropic.Anthropic(timeout=30.0, max_retries=2)


def ask_claude(client: Any, settings: Settings, req: TutorRequest) -> Answer:
    extra: dict[str, Any] = {}
    if settings.tutor_model in SERVER_FALLBACKS:
        extra = {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}
    response = client.beta.messages.create(
        model=settings.tutor_model,
        max_tokens=settings.max_output_tokens,
        system=[{"type": "text", "text": SYSTEM_PROMPT, "cache_control": {"type": "ephemeral"}}],
        messages=build_messages(req),
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": REPLY_SCHEMA}},
        **extra,
    )
    return Answer(_read(response), response.usage, response.model, getattr(response, "_request_id", None))


def _read(response: Any) -> TutorReply:
    """The structured reply, or a plain message when Claude declined or the reply is unusable."""
    if response.stop_reason == "refusal":
        return TutorReply(reply=CANNOT_HELP)
    text = next((b.text for b in response.content if b.type == "text"), "")
    try:
        data = json.loads(text)
        data["suggestedFollowups"] = list(data.get("suggestedFollowups", []))[:3]
        return TutorReply.model_validate(data)
    except (ValueError, TypeError, AttributeError, ValidationError):
        return TutorReply(reply=CANNOT_HELP)
