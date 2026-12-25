"""a copy of every confirmed source on the Wayback Machine, so that the proof outlives the page"""

from __future__ import annotations

import threading
from collections.abc import Callable, Iterator

from ..domain.models import EvidenceItem, SourceCopy
from ..ml.quotes import source_excerpt
from ..repositories.evidence import EvidenceRepository
from ..sources.archive import ArchiveRefused, CopyUnreadable, WaybackArchive, captured_at


class SourceCopier:
    def __init__(self, repo: EvidenceRepository, archive: WaybackArchive):
        self._repo = repo
        self._archive = archive
        # archive.org asks for one page at a time, and dev runs several jobs at once
        self._turn = threading.Lock()

    def save(self, evidence_id: int,
             say: Callable[[str], None] = lambda _message: None) -> SourceCopy | None:
        """the stored copy, found or made now. None when the source isn't worth
        one: not confirmed (any more), or confirmed as unrelated"""
        with self._turn:
            source = self._repo.evidence_to_copy(evidence_id)
            if source is None:
                return None
            stored = self._repo.source_copies([evidence_id]).get(evidence_id)
            if stored is not None and stored.has_quote:
                return stored
            say("Looking for a saved copy of the page…")
            address, has_quote = self._find(source), True
            if address is None:
                say("Asking the Wayback Machine to save the page…")
                address = self._archive.capture(source.url)
                has_quote = self._has_quote(address, source)
            copy = SourceCopy(url=address, captured_at=captured_at(address), has_quote=has_quote)
            self._repo.put_source_copy(evidence_id, copy)
            return copy

    def _find(self, source: EvidenceItem) -> str | None:
        """a copy that already exists and holds the quote"""
        for address in self._existing(source.url):
            try:
                if self._has_quote(address, source):
                    return address
            except (CopyUnreadable, ArchiveRefused):
                continue  # this one proves nothing, another might
        return None

    def _existing(self, url: str) -> Iterator[str]:
        """our own first: many commitments cite the same page, and a copy we just asked for isn't
        in archive.org's index yet"""
        yield from self._repo.copies_of(url)
        yield from self._archive.find(url)

    def _has_quote(self, address: str, source: EvidenceItem) -> bool:
        page = self._archive.read(address)
        return page is not None and any(source_excerpt(text, source.snippet) is not None
                                        for text in (page.text, page.whole_text))
