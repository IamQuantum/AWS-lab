"""A stand-in for the Anthropic client in tests: records each call, returns a set reply or raises a set error."""

import json
from types import SimpleNamespace
from typing import Any


class FakeClaude:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []
        self.next: Any = self.reply("What does the role's trust policy say?", ["How do I read a trust policy?"])
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self._create))

    @staticmethod
    def reply(text: str, followups: list[str] | None = None, *, stop_reason: str = "end_turn", raw: str | None = None,
              model: str = "claude-sonnet-5-5") -> SimpleNamespace:
        body = raw if raw is not None else json.dumps({"reply": text, "suggestedFollowups": followups or []})
        return SimpleNamespace(
            content=[SimpleNamespace(type="thinking", thinking=""), SimpleNamespace(type="text", text=body)],
            stop_reason=stop_reason, model=model, _request_id="req_test",
            usage=SimpleNamespace(input_tokens=1200, output_tokens=150, cache_creation_input_tokens=0, cache_read_input_tokens=900),
        )

    def _create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        if isinstance(self.next, BaseException):
            raise self.next
        return self.next
