"""the judge: the decision table, and a client that never mistakes a failure for an answer"""

import pytest
import requests

from paper_trail.domain.enums import RelationshipType as Rel
from paper_trail.ml.judge import (
    QUESTIONS,
    JevJudge,
    Judgement,
    JudgeUnavailable,
    Source,
    worth_searching,
)
from paper_trail.ml.labelling import label_from_answers


def _answers(same, done=0.1, decided=0.1, plan=0.1):
    return {"same_subject": same, "reports_done": done, "decided": decided, "only_plan": plan}


@pytest.mark.parametrize("answers, money, relationship", [
    (_answers(0.1, done=0.9), False, Rel.UNRELATED),  # about something else, whatever it says
    (_answers(0.5, done=0.9), False, Rel.INDIRECT),   # not sure it's the same project
    (_answers(0.9, done=0.9), True, Rel.DIRECT_IMPLEMENTATION),
    (_answers(0.9, decided=0.8), True, Rel.BUDGET),   # a decision that names a sum
    (_answers(0.9, decided=0.8), False, Rel.SUPPORTING),  # a decision without money isn't budget
    (_answers(0.9, plan=0.95), False, Rel.SUPPORTING),    # a plan for this very thing
    (_answers(0.9, done=0.9, plan=0.95), False, Rel.SUPPORTING),  # clearly a plan, whatever else
    (_answers(0.9), True, Rel.SUPPORTING),            # a sum alone decides nothing
])
def test_the_decision_table(answers, money, relationship):
    assert label_from_answers(answers, money) == relationship


def test_an_unsure_judgement_says_so():
    judgement = Judgement(_answers(0.5))
    assert not judgement.settled and not judgement.unrelated
    assert any("look closer" in r for r in judgement.reasons())
    assert Judgement(_answers(0.1)).unrelated


class _Response:
    def __init__(self, status, body=None):
        self.status_code, self._body, self.text = status, body, str(body)

    def json(self):
        return self._body


class _Session:
    def __init__(self, *responses):
        self.headers, self.sent, self._responses = {}, [], list(responses)

    def post(self, url, json, timeout):
        self.sent.append(json)
        answer = self._responses.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer


def _ok(*same):
    """an answer for each source in turn: its same_subject, and 0.1 for the rest"""
    return _Response(200, {"answers": {
        f"{k}.s{n}": {"type": "noul", "noul": s if k == "same_subject" else 0.1}
        for n, s in enumerate(same or (0.9,), 1) for k in QUESTIONS}})


def _src(passage="a fák …"):
    return Source("Utcafásítás III.", "Józsefvárosi Önkormányzat", "2025-06-27", passage)


def _judge(session):
    return JevJudge("key", session=session, sleep=lambda _s: None)


def test_one_request_per_commitment_asks_every_question_about_each_passage():
    session = _Session(_ok(0.9, 0.05))
    first, second = _judge(session).judge("Utcafásítás", "100 fa 2030-ig",
                                          [_src("a fák …"), _src("állás")])
    assert first.answers["same_subject"] == 0.9 and not first.unrelated and second.unrelated
    (payload,) = session.sent  # the commitment is sent once
    assert payload["model"] == "jev-1.14.0" and len(payload["questions"]) == 2 * len(QUESTIONS)
    assert payload["state"]["sources"]["s2"]["passage"] == "állás"
    # each question points at its own passage
    assert "`sources.s2.passage`" in payload["questions"]["same_subject.s2"]["instructions"]
    assert session.headers["Authorization"] == "Bearer key"
    assert _judge(_Session()).judge("a", "b", []) == []  # nothing to judge, nothing sent


def test_busy_answers_are_retried():
    session = _Session(_Response(429), requests.ConnectionError("blip"), _ok())
    assert _judge(session).judge("a", "b", [_src()])[0].answers["same_subject"] == 0.9


def test_a_failure_is_never_an_answer():
    with pytest.raises(JudgeUnavailable):
        _judge(_Session(_Response(400, {"detail": "bad"}))).judge("a", "b", [_src()])
    with pytest.raises(JudgeUnavailable):
        _judge(_Session(_Response(200, {"answers": {}}))).judge("a", "b", [_src()])
    with pytest.raises(JudgeUnavailable):
        _judge(_Session(*[_Response(503)] * 4)).judge("a", "b", [_src()])


@pytest.mark.parametrize("checkable, searched", [
    (None, True),  # not asked: searched
    (0.1, False),  # clearly a goal or a heading
    (0.5, True),   # not sure: an extra search costs less than a gap nobody sees
    (0.9, True),
])
def test_what_is_worth_searching(checkable, searched):
    assert worth_searching(checkable) == searched


def test_checkable_asks_one_question_about_the_commitment():
    session = _Session(_Response(200, {"answers": {"checkable": {"type": "noul", "noul": 0.2}}}))
    assert _judge(session).checkable("Klímabarát város", "A klímaváltozás okai…") == 0.2
    (payload,) = session.sent
    assert list(payload["questions"]) == ["checkable"]
    assert payload["state"]["commitment"]["title"] == "Klímabarát város"
    with pytest.raises(JudgeUnavailable):
        _judge(_Session(_Response(200, {"answers": {}}))).checkable("a", "b")
