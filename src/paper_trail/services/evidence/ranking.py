"""step 3: which passages of those pages are really about the commitment?

a quick comparison picks about twenty candidates, then a slower model (the reranker) reads each
one and scores it from 0 to 1
"""

from __future__ import annotations

import hashlib
import re

from ...domain.models import Commitment
from ...domain.ranking import reciprocal_rank_fusion
from ...ml.embeddings import EmbeddingProvider
from ...ml.lang import LanguageProfile
from ...ml.rerank import Reranker
from ...repositories.evidence import EvidenceRepository
from ...repositories.index import Passage, PostgresVectorIndex
from ...sources.fetch import FetchedPage
from .finding import can_be_evidence, strategy_addresses
from .reading import CHUNK_CHARS
from .run import Run

# how many passages a reviewer gets to see
TOP_K = 5
# the reranker's score below which a passage isn't worth a reviewer's time. on the first
# jozsefvaros run, every match under 0.05 and nearly every one under 0.3 was unrelated (staff
# pages, sign-up forms, bylaws), and they were 2 of every 3 matches
MIN_RELEVANCE = 0.3
# characters (spaces aside) a passage needs to say anything. on the same run, the reranker gave
# 0.86-0.98 to a navigation menu, an empty pdf page and "Loading... Translator", all under 120;
# the shortest relevant passage had 265, and a short news item ("100 trees planted, 2 million
# forints, done") has ~150
MIN_PASSAGE_CHARS = 120
# what names or frames text without saying anything: an entry of a table of contents (dots up to its
# page number, also as the row of a table), the border of a table, and the dots themselves
_NO_TEXT = re.compile(r"^(?:.*\.{5}[ .]*\d+ *|\|.*\.{5}.*\d[ |]*|[ |:-]+)$|\.{5,}", re.MULTILINE)
# more passages than any pages have
_ALL = 100_000


class PassageRanker:
    def __init__(self, repo: EvidenceRepository, index: PostgresVectorIndex,
                 embedder: EmbeddingProvider, profile: LanguageProfile,
                 reranker: Reranker | None = None, candidates: int = 20):
        self._repo = repo
        self._index = index
        self._embedder = embedder
        self._profile = profile
        self._reranker = reranker
        self._candidates = candidates

    def best(self, commitment: Commitment, pages: list[FetchedPage], domains: set[str],
             run: Run) -> list[Passage]:
        """the passages worth a reviewer's time, best first"""
        ranked = self.rank(commitment, pages, domains, run)[:TOP_K]
        if ranked:  # pages we read ahead of time count as an answer, even when the web gave none
            run.answered = True
        # the limit only makes sense for scores from 0 to 1. a reranker that scores differently
        # would lose good passages, so then we keep them all
        if not all(p.relevance is None or 0.0 <= p.relevance <= 1.0 for p in ranked):
            run.warn("The reranker's scores aren't 0-1 relevance, so weak matches "
                     "weren't filtered out.")
            return ranked
        return [p for p in ranked if p.relevance is None or p.relevance >= MIN_RELEVANCE]

    def rank(self, commitment: Commitment, pages: list[FetchedPage], domains: set[str],
             run: Run) -> list[Passage]:
        """the best passage of each document, best first"""
        question = _question(commitment)
        candidates = _with_text(self._candidate_passages(question, pages, domains))
        run.say("Ranking the best candidates…")
        return self._one_per_document(self._rerank(question, candidates, run))

    def every_passage(self, commitment: Commitment, pages: list[FetchedPage]) -> list[Passage]:
        """all passages of these pages, closest first"""
        question = _question(commitment)
        return _with_text(self._index.match(
            self._embedder.embed([question])[0], question, self._embedder.model_name, CHUNK_CHARS,
            pages, _ALL))

    def _candidate_passages(self, question: str, pages: list[FetchedPage],
                            domains: set[str]) -> list[Passage]:
        """the closest passages from the pages of this search, and from the pages of these sites
        that we read ahead of time (the corpus)"""
        embedding = self._embedder.embed([question])[0]
        model = self._embedder.model_name
        found = self._index.match(embedding, question, model, CHUNK_CHARS, pages, self._candidates)
        already_found = {(p.page.url, p.text) for p in found}
        strategies = strategy_addresses(self._repo)
        corpus = [p for p in self._index.match_corpus(embedding, question, model, domains,
                                                      self._candidates)
                  if (p.page.url, p.text) not in already_found
                  and can_be_evidence(p.page.url, strategies)]
        # merge both lists by position: first with first, second with second. the merged list is
        # no longer than one of them, so the reranker never gets more work
        both = found + corpus
        scores = reciprocal_rank_fusion([range(len(found)), range(len(found), len(both))])
        best_first = sorted(scores, key=lambda i: (-scores[i], i))
        return [both[i] for i in best_first[:self._candidates]]

    def _rerank(self, question: str, passages: list[Passage], run: Run) -> list[Passage]:
        """the same passages in the reranker's order. without one, or when it fails, they stay in
        the order they came in: that beats losing the search"""
        if self._reranker is None:
            run.warn("Ranked by text similarity only — no reranker is loaded.")
            return passages
        if not passages:
            return passages
        try:
            scores = self._reranker.score(question, [p.text for p in passages])
        except Exception as exc:
            run.warn(f"Reranker failed ({type(exc).__name__}), ranked by text similarity only.")
            return passages
        scored = [p._replace(relevance=float(score))
                  for p, score in zip(passages, scores, strict=True)]
        return sorted(scored, key=lambda p: p.relevance, reverse=True)

    def _one_per_document(self, passages: list[Passage]) -> list[Passage]:
        """only the first (best) passage of each document, so that one long report can't fill the
        whole list. the same document at another address counts as the same"""
        kept: list[Passage] = []
        urls, texts = set(), set()
        titles: list[set[str]] = []
        for passage in passages:
            page = passage.page
            text = hashlib.sha256(page.text.encode()).hexdigest()
            title = self._title_words(page.title)
            if (page.url in urls or text in texts
                    or any(_same_document(title, other) for other in titles)):
                continue
            urls.add(page.url)
            texts.add(text)
            titles.append(title)
            kept.append(passage)
        return kept

    def _title_words(self, title: str) -> set[str]:
        words = re.sub(r"[\W_]+", " ", title.lower()).split()
        return {w for w in words if len(w) > 1 and w not in self._profile.title_stopwords}


def _question(commitment: Commitment) -> str:
    return " ".join([commitment.title, commitment.summary, commitment.code or ""])


def _with_text(passages: list[Passage]) -> list[Passage]:
    """a menu, a cookie banner or a table of contents says nothing, yet the reranker can score it
    near 1"""
    return [p for p in passages if _letters(_NO_TEXT.sub("", p.text)) >= MIN_PASSAGE_CHARS]


def _letters(text: str) -> int:
    """how much a passage says: its characters, spaces aside"""
    return len("".join(text.split()))


def _same_document(title: set[str], other: set[str]) -> bool:
    """nearly the same title words. different numbers mean different years, so two documents"""
    if not title or not other:
        return False
    if {w for w in title if w.isdigit()} != {w for w in other if w.isdigit()}:
        return False
    return len(title & other) / len(title | other) >= 0.8
