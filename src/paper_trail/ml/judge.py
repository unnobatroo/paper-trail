"""how a source passage relates to a commitment, judged by TypeSafe's Jev (a System One model)

Jev answers a few small yes/no questions about the pair, each with a probability; the decision
table below turns those answers into the relationship the reviewer confirms. the questions say
what to look at, the table says what follows from it, so both can be read and changed apart.

measured on 146 labelled Józsefváros pairs (AI-labelled, data/eval): of the matches it keeps, 94%
are useful against 63% with the reranker alone; when it says a source is evidence it's right 73%
of the time against 42%. a pair it can't settle (same subject between NO and YES) is marked so a
person looks closer
"""

from __future__ import annotations

import time
from dataclasses import dataclass

import requests

from ..domain.enums import RelationshipType

# the questions, worded in one place: what reviewers audit and edit
QUESTIONS = {
    "same_subject": {
        "type": "noul",
        "instructions": "Is `source.passage` about the same project, programme or place as "
                        "`commitment`?",
        "criteria": {
            "true": "The passage concerns the very thing the commitment promises, such as the "
                    "same street-tree programme, the same square or the same energy project",
            "false": "The passage is about something else, or shares only a general theme such "
                     "as climate or green areas",
        },
    },
    "reports_done": {
        "type": "noul",
        "instructions": "Does `source.passage` report that work on `commitment` was carried out "
                        "or completed?",
        "criteria": {
            "true": "Trees were planted, a street was rebuilt, an office opened, a programme ran",
            "false": "The passage plans, proposes, discusses or only announces the work",
        },
    },
    "decided": {
        "type": "noul",
        "instructions": "Does `source.passage` record an official act on `commitment`: a council "
                        "decision, a contract or a procurement?",
    },
    "only_plan": {
        "type": "noul",
        "instructions": "Is `source.passage` a plan, an idea or a proposal for the future?",
        "criteria": {
            "true": "A strategy, a concept, a resident's idea, a call for opinions",
            "false": "A record of something decided, procured or done",
        },
    },
}
# asked once per commitment before its first search: a goal, a theme, a measured indicator or a
# section title leaves no record of being done, so searching for one only finds noise.
# measured on 90 Józsefváros strategy items (AI-labelled, 30 held out): searching unless the
# answer is a clear no keeps 48 of 50 checkable ones and skips 28 of 40 that aren't
CHECKABLE = {
    "type": "noul",
    "instructions": "Does `commitment` name something the municipality would do, build, fund or "
                    "organise?",
    "criteria": {
        "true": "A concrete action or result, such as drawing up a heat alert plan, a grant for "
                "condominium renovation, new community gardens or removing a car park",
        "false": "A goal, a vision, a theme, a measured indicator, a survey ranking or a section "
                 "title, such as 'climate-friendly city' or 'air quality improves'",
    },
}
# a yes above YES, a no below NO; between them the question isn't settled
YES, NO = 0.7, 0.3
_ANSWER = {"same_subject": "same project", "reports_done": "work done",
           "decided": "decided or contracted", "only_plan": "only a plan"}


class JudgeUnavailable(Exception):
    """the judge couldn't be asked: no answer, which is not a "no" """


@dataclass(frozen=True)
class Judgement:
    answers: dict[str, float]

    def relationship(self, money: bool) -> RelationshipType:
        """the relationship, given whether the passage names a sum (code finds money: an
        amount is exact, so it isn't a question for the model)"""
        return decide(self.answers, money)

    @property
    def unrelated(self) -> bool:
        """clearly about something else: not worth a reviewer's time"""
        return self.answers["same_subject"] < NO

    @property
    def settled(self) -> bool:
        return not NO <= self.answers["same_subject"] < YES

    def reasons(self) -> list[str]:
        said = ", ".join(f"{_ANSWER[k]} {v:.2f}" for k, v in self.answers.items())
        out = [f"Jev: {said}"]
        if not self.settled:
            out.append("Jev isn't sure it's the same project: look closer")
        return out


def worth_searching(checkable: float | None) -> bool:
    """search unless Jev clearly reads it as not checkable: an extra search costs little, a
    commitment never searched is a gap nobody sees"""
    return checkable is None or checkable >= NO


def decide(answers: dict[str, float], money: bool = False) -> RelationshipType:
    """the table: about something else is unrelated; unsure is indirect; about this commitment,
    the passage is evidence it happened when it reports the work done, budget information when
    it records a decision, contract or procurement that names a sum, and supporting otherwise
    (a decision without money, a plan or a proposal for this very thing)"""
    if answers["same_subject"] < NO:
        return RelationshipType.UNRELATED
    if answers["same_subject"] < YES:
        return RelationshipType.INDIRECT
    if answers["reports_done"] >= YES:
        return RelationshipType.DIRECT_IMPLEMENTATION
    if answers["decided"] >= YES and money:
        return RelationshipType.BUDGET
    return RelationshipType.SUPPORTING


@dataclass(frozen=True)
class Source:
    """a found passage, as the judge sees it"""
    title: str
    publisher: str
    published_on: str
    passage: str


def _about(question: dict, name: str) -> dict:
    """the same question, about one of several sources: `source.` becomes `sources.<name>.`"""
    def point(value):
        if isinstance(value, str):
            return value.replace("`source.", f"`sources.{name}.")
        if isinstance(value, dict):
            return {k: point(v) for k, v in value.items()}
        return value
    return point(question)


class JevJudge:
    """TypeSafe's System One api. one request per commitment: the commitment is sent once, each
    found passage under its own name with its own questions, all answered together"""

    def __init__(self, api_key: str, model: str = "jev-1.14.0",
                 url: str = "https://api.typesafe.ai/v1/systemone", timeout: float = 60,
                 session: requests.Session | None = None, sleep=time.sleep):
        self.model, self._url, self._timeout, self._sleep = model, url, timeout, sleep
        self._session = session or requests.Session()
        self._session.headers.update({"Authorization": f"Bearer {api_key}"})

    def judge(self, commitment_title: str, commitment_quote: str,
              sources: list[Source]) -> list[Judgement]:
        """how each source relates to the commitment, in the order given"""
        if not sources:
            return []
        names = [f"s{n}" for n in range(1, len(sources) + 1)]
        state = {"commitment": {"title": commitment_title, "quote_from_strategy": commitment_quote},
                 "sources": {name: {"title": s.title, "publisher": s.publisher,
                                    "date": s.published_on, "passage": s.passage}
                             for name, s in zip(names, sources, strict=True)}}
        questions = {f"{key}.{name}": _about(question, name)
                     for name in names for key, question in QUESTIONS.items()}
        body = self._ask({"model": self.model, "state": state, "questions": questions})
        try:
            return [Judgement({key: float(body["answers"][f"{key}.{name}"]["noul"])
                               for key in QUESTIONS}) for name in names]
        except (ValueError, KeyError, TypeError) as exc:
            raise JudgeUnavailable(f"unexpected answer: {exc}") from exc

    def checkable(self, title: str, quote: str) -> float:
        """the probability that the commitment names something the municipality would do"""
        body = self._ask({"model": self.model,
                          "state": {"commitment": {"title": title, "quote_from_strategy": quote}},
                          "questions": {"checkable": CHECKABLE}})
        try:
            return float(body["answers"]["checkable"]["noul"])
        except (ValueError, KeyError, TypeError) as exc:
            raise JudgeUnavailable(f"unexpected answer: {exc}") from exc

    def _ask(self, payload: dict) -> dict:
        for attempt in range(4):
            try:
                response = self._session.post(self._url, json=payload, timeout=self._timeout)
            except requests.RequestException as exc:
                if attempt == 3:
                    raise JudgeUnavailable(type(exc).__name__) from exc
                self._sleep(2 ** attempt)
                continue
            if response.status_code in (429, 500, 502, 503, 504) and attempt < 3:
                self._sleep(2 ** attempt)
                continue
            if response.status_code != 200:
                raise JudgeUnavailable(f"{response.status_code}: {response.text[:200]}")
            try:
                return response.json()
            except ValueError as exc:
                raise JudgeUnavailable("the answer isn't json") from exc
        raise JudgeUnavailable("retries exhausted")


def get_judge(api_key: str | None, model: str) -> JevJudge | None:
    """no key, no judge: the evidence search falls back to its rules"""
    return JevJudge(api_key, model) if api_key else None
