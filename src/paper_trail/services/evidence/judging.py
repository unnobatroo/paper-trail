"""step 4: ask the judge (TypeSafe's Jev model) what each passage says about the commitment

the judge is optional. without it, or when it can't be reached, simple rules decide in step 5
"""

from __future__ import annotations

from ...domain.models import Commitment, saved_id
from ...ml import judge as jev
from ...ml.judge import JevJudge, Judgement, JudgeUnavailable, Source
from ...repositories.evidence import EvidenceRepository
from ...repositories.index import Passage
from .finding import Sources
from .run import Run


class PassageJudge:
    def __init__(self, repo: EvidenceRepository, judge: JevJudge | None = None):
        self._repo = repo
        self._judge = judge

    def worth_searching(self, commitment: Commitment, run: Run) -> bool:
        """whether the commitment is something the municipality would do. a goal, a theme or a
        heading isn't, so no page could show it was done"""
        return jev.worth_searching(self._checkable(commitment, run))

    def _checkable(self, commitment: Commitment, run: Run) -> float | None:
        """how sure the judge is of that, asked once and saved. None when we don't know, and then
        the commitment is searched"""
        if commitment.checkable is not None or self._judge is None:
            return commitment.checkable
        try:
            checkable = self._judge.checkable(commitment.title, self._own_words(commitment))
        except JudgeUnavailable as exc:
            run.warn(f"The judge couldn't be asked whether this can be checked "
                     f"({exc}); it was searched anyway.")
            return None
        self._repo.set_checkable(saved_id(commitment.id), checkable)
        return checkable

    def related(self, commitment: Commitment, passages: list[Passage], sources: Sources,
                run: Run) -> list[tuple[Passage, Judgement | None]]:
        """each passage with what the judge says about it, without the ones about something
        else"""
        judgements = self._judge_all(commitment, passages, sources, run)
        return [(passage, judgement)
                for passage, judgement in zip(passages, judgements, strict=True)
                if judgement is None or not judgement.unrelated]

    def _judge_all(self, commitment: Commitment, passages: list[Passage], sources: Sources,
                   run: Run) -> list[Judgement | None]:
        no_judgements: list[Judgement | None] = [None] * len(passages)
        if self._judge is None or not passages:
            return no_judgements
        questions = [Source(p.page.title, sources.publisher(p.page.url),
                            str(p.page.published_on or ""), p.text) for p in passages]
        try:
            return list(self._judge.judge(commitment.title, self._own_words(commitment),
                                          questions))
        except JudgeUnavailable as exc:
            run.warn(f"The judge couldn't be asked ({exc}); the rules suggested "
                     "the relationship.")
            return no_judgements

    def _own_words(self, commitment: Commitment) -> str:
        """the strategy's own sentence. our summary is a paraphrase, and it can make a heading
        ("A1.2. Közös zöld-értékünk") sound like an action"""
        return self._repo.strategy_quote(saved_id(commitment.id)) or commitment.summary
