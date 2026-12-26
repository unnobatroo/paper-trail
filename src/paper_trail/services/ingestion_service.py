"""ingestion: strategy pdf -> candidates waiting for review"""

from __future__ import annotations

import hashlib
import logging
from collections.abc import Callable
from contextlib import closing
from pathlib import Path

from ..domain.models import DocumentPage, PolicyCandidate, SourceDocument
from ..ml.asking import ReadReport
from ..ml.extraction import Extractor
from ..repositories.policy import PolicyRepository
from ..sources.parsers import DocumentParser, PypdfDocumentParser

log = logging.getLogger(__name__)

# runs a page may come back unread before ingest stops asking for it
MAX_PAGE_MISSES = 3


class IngestionService:
    def __init__(self, repo: PolicyRepository, extractor: Extractor,
                 parser: DocumentParser | None = None):
        self._repo = repo
        self._extractor = extractor
        self._parser = parser or PypdfDocumentParser()

    def ingest(self, pdf: str | Path | bytes, title: str, publisher: str,
               url: str = "", on_progress: Callable[[str], None] | None = None,
               warnings: list[str] | None = None) -> tuple[int, int]:
        """gives (document_id, candidates stored by this call). pdf is a path or raw bytes.

        each window of pages lands with its candidates in one transaction as soon as the
        model finishes it, so a retried job skips what's done. on_progress runs after every
        window: the job queue passes progress(), which raises once the lease is lost. warnings
        collects what the reviewer should know
        """
        say = on_progress or (lambda _msg: None)
        doc_id = self._repo.add_document(SourceDocument(
            title=title, publisher=publisher, url=url,
        ))
        content = pdf if isinstance(pdf, bytes) else Path(pdf).read_bytes()
        pages = self._parser.pages(content)
        if warnings is not None:
            warnings.extend(_blank_page_warnings(pages))
        record = PageRecord(self._repo, self._extractor, doc_id, content)
        to_ask, given_up = _pages_to_ask(pages, record)
        if given_up:
            log.warning("giving up on pages %s of %r: unread in %d runs",
                        given_up, title, MAX_PAGE_MISSES)
        # this call's own report: in-process jobs share the extractor
        report = ReadReport()
        added = self._read_and_save(to_ask, len(pages), record, report, say)
        if warnings is not None:
            warnings.extend(_left_out_warnings(report))
        if given_up:
            say(f"page {len(pages)}/{len(pages)}, skipped unreadable pages {given_up}")
        return doc_id, added

    def _read_and_save(self, to_ask: list[DocumentPage], total: int, record: PageRecord,
                       report: ReadReport, say: Callable[[str], None]) -> int:
        """ask the model for these pages and save each window as it comes back. gives how many
        candidates are new"""
        finished = total - len(to_ask)
        unsaved = {p.page_number for p in to_ask}
        say(f"page {finished}/{total}")
        added = 0
        # closing: a raise here (lost lease) cancels the windows not yet sent to the model
        try:
            with closing(self._extractor.extract_windows(to_ask, report)) as windows:
                for window, cands in windows:
                    added += record.save(window, _quoted_from(window, cands))
                    finished += len(window)
                    unsaved -= {p.page_number for p in window}
                    say(f"page {finished}/{total}")
        finally:
            # a page answered unusably counts as a miss, in a finally so a later window's crash
            # doesn't drop it
            record.add_misses(report.missed() & unsaved)
        return added


class PageRecord:
    """what the database remembers about one pdf's pages: which were read, which came back unread"""

    def __init__(self, repo: PolicyRepository, extractor: Extractor, doc_id: int, content: bytes):
        self._repo = repo
        self._doc_id = doc_id
        self._key = extractor.name
        # unread runs are counted per extractor config, so raising max_tokens gets a fresh try
        self._miss_key = extractor.miss_key
        # checkpoints belong to these bytes: the same url may serve a revised pdf next time
        self._digest = hashlib.sha256(content).hexdigest()

    def read(self) -> set[int]:
        return self._repo.ingested_pages(self._doc_id, self._key, self._digest)

    def misses(self) -> dict[int, int]:
        return self._repo.page_misses(self._doc_id, self._miss_key, self._digest)

    def save(self, window: list[DocumentPage], cands: list[PolicyCandidate]) -> int:
        """store the candidates and mark their pages as read. gives how many are new"""
        for c in cands:
            c.document_id = self._doc_id
        return self._repo.add_page_candidates(self._doc_id, self._key, self._digest,
                                              [p.page_number for p in window], cands)

    def add_misses(self, pages: set[int]) -> None:
        self._repo.add_page_misses(self._doc_id, self._miss_key, self._digest, sorted(pages))


def _blank_page_warnings(pages: list[DocumentPage]) -> list[str]:
    blank = [str(p.page_number) for p in pages if not p.text.strip()]
    if not blank:
        return []
    return [f"No text could be read on these pages: {', '.join(blank)}. "
            "If they are scans, any commitments on them are missing."]


def _left_out_warnings(report: ReadReport) -> list[str]:
    reasons = (("without a title or text", report.empty_items),
               ("with a quote that isn't on the page they name", report.missing_quotes))
    return [f"The model gave some items {reason}, and they were left out: "
            + ", ".join(f"{n} on page {page}" for page, n in sorted(pages.items()))
            + ". Check those pages for missing commitments."
            for reason, pages in reasons if pages]


def _pages_to_ask(pages: list[DocumentPage],
                  record: PageRecord) -> tuple[list[DocumentPage], list[int]]:
    """(the pages the model should read now, the page numbers given up on)"""
    done, misses = record.read(), record.misses()
    # a page with no text is never sent or checkpointed: if its ocr failed, a later run
    # with working ocr must still be able to read it, and checking a blank costs nothing
    unread = [p for p in pages if p.page_number not in done and p.text.strip()]
    # a page that came back unread MAX_PAGE_MISSES times is given up on, not retried forever
    to_ask = [p for p in unread if misses.get(p.page_number, 0) < MAX_PAGE_MISSES]
    given_up = [p.page_number for p in unread if misses.get(p.page_number, 0) >= MAX_PAGE_MISSES]
    return to_ask, given_up


def _quoted_from(window: list[DocumentPage],
                 cands: list[PolicyCandidate]) -> list[PolicyCandidate]:
    """the candidates whose quote really is on the page they name. only the window's own pages
    count, the ones it checkpoints"""
    page_text = {p.page_number: p.text for p in window}
    for c in cands:
        c.excerpt_on_page = bool(c.source_excerpt.strip()) and (
            c.source_excerpt in page_text.get(c.source_page, ""))
    return [c for c in cands if c.excerpt_on_page]
