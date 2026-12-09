import copy

import pytest
from pydantic import ValidationError

from tutor.models import MAX_STATE_BYTES, TutorReply, TutorRequest

VALID = {
    "lab": {"id": "s3-private-bucket-ec2-access", "step": "grant-read", "goal": "The instance can only read reports.", "concepts": ["iam-roles"]},
    "state": {"resources": {"bucket:reports": {"id": "bucket:reports", "type": "s3:bucket", "props": {"name": "reports"}}}},
    "recentCommands": [{"action": "CreateRole", "params": {"RoleName": "app"}, "result": "ok"}],
    "checks": {"create-role": True, "grant-read": False},
    "messages": [{"role": "user", "content": "Why can't my role read the bucket?"}],
    "mode": "hint",
}


def with_(**changes):
    body = copy.deepcopy(VALID)
    body.update(changes)
    return body


def test_a_valid_request_parses_with_the_spec_names():
    req = TutorRequest.model_validate(VALID)
    assert req.lab is not None and req.lab.step == "grant-read"
    assert req.recentCommands[0].result == "ok"
    assert req.messages[-1].role == "user"


def test_lab_step_and_lab_itself_may_be_missing():
    assert TutorRequest.model_validate(with_(lab={**VALID["lab"], "step": None})).lab.step is None
    assert TutorRequest.model_validate(with_(lab=None)).lab is None  # the app enforces the scope flag


def message(role="user", content="hi"):
    return {"role": role, "content": content}


@pytest.mark.parametrize("body", [
    pytest.param(with_(recentCommands=[VALID["recentCommands"][0]] * 11), id="11 commands"),
    pytest.param(with_(messages=[message()] * 21), id="21 messages"),
    pytest.param(with_(messages=[]), id="no messages"),
    pytest.param(with_(messages=[message(), message("assistant")]), id="last message from the assistant"),
    pytest.param(with_(messages=[message(content="")]), id="empty message"),
    pytest.param(with_(messages=[message(content="x" * 4001)]), id="4001-character message"),
    pytest.param(with_(messages=[message(role="system")]), id="a system message from the browser"),
    pytest.param(with_(user_id="someone-else"), id="a user id in the body"),
    pytest.param(with_(mode="solve-it-for-me"), id="unknown mode"),
    pytest.param(with_(recentCommands=[{**VALID["recentCommands"][0], "result": "maybe"}]), id="unknown command result"),
    pytest.param(with_(lab={**VALID["lab"], "extra": 1}), id="unknown lab field"),
])
def test_bad_requests_fail_validation(body):
    with pytest.raises(ValidationError):
        TutorRequest.model_validate(body)


def test_the_state_snapshot_is_capped_at_64_kib():
    def state_of(size: int):
        filler = "x" * (size - len('{"blob": ""}'))
        return {"blob": filler}
    assert MAX_STATE_BYTES == 64 * 1024
    TutorRequest.model_validate(with_(state=state_of(MAX_STATE_BYTES)))
    with pytest.raises(ValidationError, match="64 KiB"):
        TutorRequest.model_validate(with_(state=state_of(MAX_STATE_BYTES + 1)))


def test_a_reply_has_at_most_three_followups():
    assert TutorReply(reply="What does the trust policy say?", suggestedFollowups=["a", "b", "c"]).reply
    with pytest.raises(ValidationError):
        TutorReply(reply="x", suggestedFollowups=["a", "b", "c", "d"])
