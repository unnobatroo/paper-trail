"""ingestion: strategy pdf -> candidates waiting for review"""

from __future__ import annotations

import hashlib
import logging
from collections.abc import Callable
from contextlib import closing
from pathlib import Path

from ..domain.models import SourceDocument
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
        doc_id = self._repo.add_document(SourceDocument(
            title=title, publisher=publisher, url=url,
        ))
        content = pdf if isinstance(pdf, bytes) else Path(pdf).read_bytes()
        pages = self._parser.pages(content)
        blank = [p.page_number for p in pages if not p.text.strip()]
        if blank and warnings is not None:
            warnings.append(f"No text could be read on these pages: {', '.join(map(str, blank))}. "
                            "If they are scans, any commitments on them are missing.")
        key = self._extractor.name
        # checkpoints belong to these bytes: the same url may serve a revised pdf next time
        digest = hashlib.sha256(content).hexdigest()
        done = self._repo.ingested_pages(doc_id, key, digest)
        # a page with no text is never sent or checkpointed: if its ocr failed, a later run
        # with working ocr must still be able to read it, and checking a blank costs nothing
        # unread runs are counted per extractor config, so raising max_tokens gets a fresh try
        miss_key = self._extractor.miss_key
        misses = self._repo.page_misses(doc_id, miss_key, digest)
        todo = [p for p in pages if p.page_number not in done and p.text.strip()]
        # a page that came back unread MAX_PAGE_MISSES times is given up on, not retried forever
        given_up = [p for p in todo if misses.get(p.page_number, 0) >= MAX_PAGE_MISSES]
        if given_up:
            log.warning("giving up on pages %s of %r: unread in %d runs",
                        [p.page_number for p in given_up], title, MAX_PAGE_MISSES)
        todo = [p for p in todo if p not in given_up]
        say = on_progress or (lambda _msg: None)
        finished = len(pages) - len(todo)
        asked = {p.page_number for p in todo}
        say(f"page {finished}/{len(pages)}")
        n = 0
        # this call's own report: in-process jobs share the extractor
        report = ReadReport()
        # closing: a raise here (lost lease) cancels the windows not yet sent to the model
        try:
            with closing(self._extractor.extract_windows(todo, report)) as windows:
                for window, cands in windows:
                    # receipts only count on the window's own pages, the ones it checkpoints
                    page_text = {p.page_number: p.text for p in window}
                    kept = []
                    for c in cands:
                        c.document_id = doc_id
                        c.excerpt_on_page = bool(c.source_excerpt.strip()) and (
                            c.source_excerpt in page_text.get(c.source_page, ""))
                        if c.excerpt_on_page:
                            kept.append(c)
                    n += self._repo.add_page_candidates(doc_id, key, digest,
                                                          list(page_text), kept)
                    finished += len(window)
                    asked -= set(page_text)
                    say(f"page {finished}/{len(pages)}")
        finally:
            # a page answered unusably counts as a miss, in a finally so a later window's crash
            # doesn't drop it
            self._repo.add_page_misses(doc_id, miss_key, digest, sorted(report.missed() & asked))
        if given_up:
            say(f"page {len(pages)}/{len(pages)}, skipped unreadable pages "
                f"{[p.page_number for p in given_up]}")
        return doc_id, n
