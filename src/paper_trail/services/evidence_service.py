"""the evidence search: what do official pages say about one commitment?

find_evidence below runs five steps in order. each step has its own file in services/evidence/:

  1. finding.py    which official pages could be about it
  2. reading.py    download those pages and store their text
  3. ranking.py    pick the few passages that are really about it
  4. judging.py    ask a model what each passage says about it. with that model, reports.py
                   also has it read the council's own progress reports in full
  5. recording.py  save them as suggestions

nothing here decides anything. a person accepts or rejects every suggestion
"""

from __future__ import annotations

from collections.abc import Callable

from ..domain.models import Commitment, EvidenceLink, saved_id
from ..ml.embeddings import EmbeddingProvider
from ..ml.judge import JevJudge, Judgement
from ..ml.lang import LanguageProfile
from ..ml.rerank import Reranker
from ..repositories.evidence import EvidenceRepository
from ..repositories.index import Passage, PostgresPageStore, PostgresVectorIndex
from ..sources import fetch as fetching
from ..sources.site_records import SiteRecords
from ..sources.web_search import SearchProvider
from .evidence.finding import PageFinder, Sources
from .evidence.judging import PassageJudge
from .evidence.ranking import PassageRanker
from .evidence.reading import MAX_PAGE_CHARS, PageReader
from .evidence.recording import MatchRecorder
from .evidence.reports import ReportChecker
from .evidence.run import Run


class EvidenceService:
    def __init__(
            self,
            repo: EvidenceRepository,
            search: SearchProvider,
            embedder: EmbeddingProvider,
            profile: LanguageProfile | None = None,
            # finding
            allowed_domains: tuple[str, ...] = (),
            records: SiteRecords | None = None,
            crawler=None,
            # reading
            fetcher=None,
            parser=None,
            max_fetch_workers: int = 2,
            max_doc_chars: int = MAX_PAGE_CHARS,
            page_store: PostgresPageStore | None = None,
            vector_index: PostgresVectorIndex | None = None,
            # ranking
            reranker: Reranker | None = None,
            candidates: int = 20,
            # judging
            judge: JevJudge | None = None,
            # recording
            ner=None,
            baseline_year: int | None = None,
    ):
        self._repo = repo
        # the strategy's year: older evidence can only be background
        self.baseline_year = baseline_year
        profile = profile or LanguageProfile.empty()
        pages = page_store or PostgresPageStore(repo.dsn)
        index = vector_index or PostgresVectorIndex(repo.dsn, ts_config=profile.ts_config)

        def fetch(url, domains, may=None):
            return fetching.fetch(url, domains, parser=parser, may=may)

        self.finder = PageFinder(repo, search, profile, records, crawler, allowed_domains)
        self.reader = PageReader(fetcher or fetch, pages, index, embedder, max_fetch_workers,
                                 max_doc_chars)
        self.ranker = PassageRanker(repo, index, embedder, profile, reranker, candidates)
        self.judge = PassageJudge(repo, judge)
        # reading whole reports is the judge's work: the reranker alone can't tell what they say
        self.reports = ReportChecker(repo, pages, self.ranker, self.judge) if judge else None
        self.recorder = MatchRecorder(repo, profile, ner, baseline_year)

    def find_evidence(self, commitment: Commitment,
                      progress: Callable[[str], None] | None = None,
                      warnings: list[str] | None = None) -> list[EvidenceLink]:
        """search for one commitment and save what was found as suggestions. progress is called
        with a short message at each step, warnings collects what the reviewer should know"""
        run = Run(progress or (lambda _message: None), [] if warnings is None else warnings)
        if not self.judge.worth_searching(commitment, run):
            run.warn("Jev reads this as a goal, a theme or a heading, not something "
                     "the municipality would do, so it wasn't searched.")
            return []

        run.say("Finding official sources…")
        self.finder.crawl(commitment, run)
        sources = self.finder.sources_for(commitment)
        passages = self.find_passages(commitment, sources, run)
        from_reports, passages = self._check_reports(commitment, passages, sources, run)
        # a person already decided on these pages: leave them alone
        passages = [p for p in passages if not self._decided(commitment, p.page.url)]
        judged = from_reports + self.judge.related(commitment, passages, sources, run)
        links = self.recorder.record_all(commitment, judged, sources)

        if run.reports_unchecked:
            run.warn("The council's progress reports weren't checked in full, so this search "
                     "doesn't count as finished. Search again later.")
        elif run.answered:
            # finding nothing is an answer too
            self._repo.mark_searched(saved_id(commitment.id))
        else:
            run.warn("No source could be read, so this commitment stays in To search "
                     "to be tried again.")
        return links

    def _check_reports(self, commitment: Commitment, passages: list[Passage], sources: Sources,
                       run: Run) -> tuple[list[tuple[Passage, Judgement]], list[Passage]]:
        """what the council's progress reports say, and the search's passages without the ones the
        judge has read there or found a better one for. when the reports can't be checked, the
        search's passages stand"""
        reports = [page for page in (self.reports.reports(sources, run) if self.reports else [])
                   if not self._decided(commitment, page.url)]
        if not self.reports or not reports:
            return [], passages
        to_check = self.reports.passages(commitment, reports, run)
        found = self.reports.check(commitment, to_check, sources, run)
        if found is None:
            run.reports_unchecked = True
            return [], passages
        # a passage the judge read and wasn't sure about goes too: on 67 promises, keeping those
        # added 7 passages and not one right one. by text, because the same report can stand at
        # several addresses
        matched = {p.page.text for p, _ in found}
        read = {(p.page.text, p.text) for p in to_check}
        return found, [p for p in passages
                       if p.page.text not in matched and (p.page.text, p.text) not in read]

    def _decided(self, commitment: Commitment, url: str) -> bool:
        return self._repo.reviewed_evidence_id(saved_id(commitment.id), url) is not None

    def find_passages(self, commitment: Commitment, sources: Sources, run: Run) -> list[Passage]:
        """steps 1 to 3: the passages worth a reviewer's time, best first. saves no suggestion"""
        urls = self.finder.find(commitment, sources, run)
        pages = self.reader.read_all(urls, sources, run)
        self.reader.index_all(pages, run)
        return self.ranker.best(commitment, pages, sources.domains, run)
