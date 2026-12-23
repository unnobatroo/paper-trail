"""the city's own progress reports: every passage is read, not only the ones a search ranks high

a report covers hundreds of promises, so the passage about one of them is easily outranked. on 28
Józsefváros promises the reports show progress on (AI-labelled), search alone found the right
passage for 10; asking the judge about every passage found it for 19
"""

from __future__ import annotations

from ...domain.models import Commitment
from ...ml.judge import Judgement
from ...repositories.index import Passage, PostgresPageStore
from ...sources.fetch import FetchedPage
from .finding import Sources
from .judging import PassageJudge
from .ranking import TOP_K, PassageRanker
from .run import Run

# passages per request, as many as the judge gets from a search
_BATCH = 5
# the most a search may ask about, 200 requests: about 4 cents with Jev. three reports have ~300
MAX_PASSAGES = 1000


class ReportChecker:
    def __init__(self, pages: PostgresPageStore, ranker: PassageRanker, judge: PassageJudge):
        self._pages = pages
        self._ranker = ranker
        self._judge = judge

    def reports(self, sources: Sources) -> list[FetchedPage]:
        """the progress reports among the sources, as far as they could be read"""
        pages = [self._pages.get(s.url) for s in sources.registry if s.progress_report]
        return [page for page in pages if page is not None]

    def check(self, commitment: Commitment, reports: list[FetchedPage], sources: Sources,
              run: Run) -> list[tuple[Passage, Judgement]] | None:
        """each report's best passage about the commitment, when it has one. None when the judge
        couldn't be asked about all of them, which doesn't mean the reports say nothing"""
        passages = self._ranker.every_passage(commitment, reports, MAX_PASSAGES + 1)
        if len(passages) > MAX_PASSAGES:
            run.warn(f"The city's progress reports are long: only the {MAX_PASSAGES} closest "
                     "passages were checked.")
            passages = passages[:MAX_PASSAGES]
        run.say(f"Checking {len(passages)} passages of the city's progress reports…")
        best: dict[str, tuple[Passage, Judgement]] = {}
        for start in range(0, len(passages), _BATCH):
            for passage, judgement in self._judge.related(
                    commitment, passages[start:start + _BATCH], sources, run):
                if judgement is None:
                    return None
                url = passage.page.url
                if judgement.same_project and (
                        url not in best or _strength(judgement) > _strength(best[url][1])):
                    best[url] = passage, judgement
        return sorted(best.values(), key=lambda m: _strength(m[1]), reverse=True)[:TOP_K]


def _strength(judgement: Judgement) -> float:
    """about this very project, and saying that something happened"""
    answers = judgement.answers
    return answers["same_subject"] + max(answers["reports_done"], answers["decided"])
