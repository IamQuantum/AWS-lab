"""Spec 6.1: what the web app sends and what it gets back. Unknown fields are refused, so identity can never come from the body."""

import json
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

MAX_STATE_BYTES = 64 * 1024


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LabContext(Strict):
    id: str
    step: str | None = None
    goal: str
    concepts: list[str] = []


class RecentCommand(Strict):
    action: str
    params: dict[str, Any] = {}
    result: Literal["ok", "error"]


class ChatMessage(Strict):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class TutorRequest(Strict):
    lab: LabContext | None = None
    state: dict[str, Any]
    recentCommands: list[RecentCommand] = Field(default=[], max_length=10)
    checks: dict[str, bool] = {}
    messages: list[ChatMessage] = Field(min_length=1, max_length=20)
    mode: Literal["hint", "explain", "debrief"]

    @field_validator("state")
    @classmethod
    def capped(cls, state: dict[str, Any]) -> dict[str, Any]:
        if len(json.dumps(state, sort_keys=True).encode()) > MAX_STATE_BYTES:
            raise ValueError("the state snapshot is over 64 KiB")
        return state

    @field_validator("messages")
    @classmethod
    def learner_speaks_last(cls, messages: list[ChatMessage]) -> list[ChatMessage]:
        if messages[-1].role != "user":
            raise ValueError("the last message must be the learner's")
        return messages


class TutorReply(Strict):
    reply: str
    suggestedFollowups: list[str] = Field(default=[], max_length=3)
