"""the council's own progress reports: every passage is read, not only the ones a search ranks high

a report covers hundreds of promises, so the passage about one of them is easily outranked. on 28
Józsefváros promises the reports show progress on (AI-labelled), search alone found the right
passage for 10; asking the judge about every passage found it for 19
"""

from __future__ import annotations

from ...domain.models import Commitment
from ...ml.judge import Judgement
from ...repositories.evidence import EvidenceRepository
from ...repositories.index import Passage, PostgresPageStore
from ...sources.fetch import FetchedPage
from .finding import Sources, can_be_evidence, strategy_addresses
from .judging import PassageJudge
from .ranking import TOP_K, PassageRanker
from .run import Run

# passages per request, as many as the judge gets from a search
_BATCH = 5
# the most a search may ask about, 200 requests: about 4 cents with Jev. three reports have ~300
MAX_PASSAGES = 1000


class ReportChecker:
    def __init__(self, repo: EvidenceRepository, pages: PostgresPageStore, ranker: PassageRanker,
                 judge: PassageJudge):
        self._repo = repo
        self._pages = pages
        self._ranker = ranker
        self._judge = judge

    def reports(self, sources: Sources, run: Run) -> list[FetchedPage]:
        """the progress reports among the sources, as far as they could be read"""
        strategies = strategy_addresses(self._repo)
        # saved without the #page=17 an address can end in
        urls = dict.fromkeys(s.url.split("#")[0] for s in sources.registry
                             if s.progress_report and can_be_evidence(s.url, strategies))
        pages = {url: self._pages.get(url) for url in urls}
        for url in [url for url, page in pages.items() if page is None]:
            run.warn(f"The council's progress report {url} couldn't be read, so it wasn't checked.")
        return [page for page in pages.values() if page is not None]

    def passages(self, commitment: Commitment, reports: list[FetchedPage],
                 run: Run) -> list[Passage]:
        """what there is to check in the reports, closest first, up to the limit"""
        passages = self._ranker.every_passage(commitment, reports)
        if len(passages) > MAX_PASSAGES:
            run.warn(f"The council's progress reports are long: only the {MAX_PASSAGES} closest "
                     "passages were checked.")
        return passages[:MAX_PASSAGES]

    def check(self, commitment: Commitment, passages: list[Passage], sources: Sources,
              run: Run) -> list[tuple[Passage, Judgement]] | None:
        """each report's best passage about the commitment, when it has one. None when the judge
        couldn't be asked about all of them, which doesn't mean the reports say nothing"""
        run.say(f"Checking {len(passages)} passages of the council's progress reports…")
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
