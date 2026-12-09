import anthropic
import httpx
import pytest

from tutor.claude import CANNOT_HELP, ask_claude
from tutor.fake_claude import FakeClaude
from tutor.models import TutorRequest
from tutor.prompt import SYSTEM_PROMPT
from tutor.test_models import VALID
from tutor.testing import test_settings

REQ = TutorRequest.model_validate(VALID)


def ask(fake: FakeClaude, **settings):
    return ask_claude(fake, test_settings(**settings), REQ)


def test_one_call_with_the_model_cache_effort_format_and_fallback():
    fake = FakeClaude()
    answer = ask(fake)
    call = fake.calls[0]
    assert call["model"] == "claude-sonnet-5-5"
    assert call["max_tokens"] == 1024
    assert call["system"] == [{"type": "text", "text": SYSTEM_PROMPT, "cache_control": {"type": "ephemeral"}}]
    assert call["output_config"]["effort"] == "low"
    assert call["output_config"]["format"]["type"] == "json_schema"
    assert (call["fallbacks"], call["betas"]) == ("default", ["server-side-fallback-2026-07-01"])
    assert "thinking" not in call  # Sonnet 5.5 rejects disabled thinking; leave it to the model
    assert answer.reply.reply == "What does the role's trust policy say?"
    assert answer.reply.suggestedFollowups == ["How do I read a trust policy?"]
    assert (answer.model, answer.request_id, answer.usage.output_tokens) == ("claude-sonnet-5-5", "req_test", 150)


def test_a_model_without_server_fallbacks_gets_none():
    fake = FakeClaude()
    ask(fake, tutor_model="claude-haiku-5-5")
    assert "fallbacks" not in fake.calls[0] and "betas" not in fake.calls[0]


def test_more_than_three_followups_are_cut_to_three():
    fake = FakeClaude()
    fake.next = FakeClaude.reply("ok", ["a", "b", "c", "d"])
    assert ask(fake).reply.suggestedFollowups == ["a", "b", "c"]


@pytest.mark.parametrize("response", [
    pytest.param(FakeClaude.reply("", stop_reason="refusal", raw=""), id="refused"),
    pytest.param(FakeClaude.reply("", raw="not json"), id="not json"),
    pytest.param(FakeClaude.reply("", raw='{"reply": "cut off', stop_reason="max_tokens"), id="cut off"),
    pytest.param(FakeClaude.reply("", raw='{"answer": "wrong shape"}'), id="wrong shape"),
])
def test_a_reply_it_cannot_use_becomes_a_plain_message_but_still_counts_its_tokens(response):
    fake = FakeClaude()
    fake.next = response
    answer = ask(fake)
    assert answer.reply.reply == CANNOT_HELP and answer.reply.suggestedFollowups == []
    assert answer.usage is response.usage


def test_sdk_errors_are_left_for_the_endpoint_to_map():
    fake = FakeClaude()
    fake.next = anthropic.APIConnectionError(request=httpx.Request("POST", "https://api.anthropic.com/v1/messages"))
    with pytest.raises(anthropic.APIConnectionError):
        ask(fake)
