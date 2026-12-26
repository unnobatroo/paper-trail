"""asking the model about pages, and asking again in smaller pieces when an answer is unusable"""

from __future__ import annotations

import logging
import threading
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import NamedTuple

import openai
from pydantic import BaseModel, ConfigDict, Field

from ..domain.models import DocumentPage

log = logging.getLogger(__name__)

# how often a page is cut in two before we give up on it: into halves, then quarters
MAX_SPLITS = 2


# the model is sent the json schema of these two, their names included: renaming one changes
# every request
class _Item(BaseModel):
    model_config = ConfigDict(extra="forbid")
    # caps go out as json-schema maxLength, otherwise small models paste whole paragraphs,
    # run out of tokens and the json never closes
    type: str
    normalized_title: str = Field(max_length=120)
    text: str = Field(max_length=400)
    page: int
    excerpt: str = Field(max_length=300)


class _Reply(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[_Item]


class Answer(NamedTuple):
    """what the model said about some pages, None when it was no use"""
    pages: list[DocumentPage]
    reply: _Reply | None


@dataclass
class ReadReport:
    """what one read of a document learned about its pages, for ingest's miss count and its
    warnings. one per ingest call: in-process jobs share the extractor, so the report can't live
    on it"""
    unread: set[int] = field(default_factory=set)  # answered, unusably
    api_failed: set[int] = field(default_factory=set)  # a request failed: nothing known
    # page -> how many of its items were left out for having no title or no text
    empty_items: Counter[int] = field(default_factory=Counter)
    # page -> how many of its items were left out because their quote isn't on it
    missing_quotes: Counter[int] = field(default_factory=Counter)
    _lock: threading.Lock = field(default_factory=threading.Lock, repr=False)

    def answered_unusably(self, page: int) -> None:
        with self._lock:
            self.unread.add(page)

    def request_failed(self, page: int) -> None:
        with self._lock:
            self.api_failed.add(page)

    def item_was_empty(self, page: int) -> None:
        with self._lock:
            self.empty_items[page] += 1

    def quote_was_missing(self, page: int) -> None:
        with self._lock:
            self.missing_quotes[page] += 1

    def missed(self) -> set[int]:
        """pages that count toward giving up: answered unusably, never for want of a server"""
        with self._lock:
            return self.unread - self.api_failed


class PageAsker:
    """gets an answer for every page of a window. `ask` sends pages to the model once: a reply,
    None for unusable json, or an openai.APIError"""

    def __init__(self, ask: Callable[[list[DocumentPage]], _Reply | None]):
        self._ask = ask

    def ask_window(self, window: list[DocumentPage], report: ReadReport) -> list[Answer]:
        """one answer for the whole window, or page by page when it fails, one bad answer can't
        lose four pages"""
        reply = self._ask_together(window)
        if reply is not None:
            return [Answer(window, reply)]
        answers = []
        for page in window:
            # a window of one was just asked as a whole, so go on to its halves
            reply = (self._ask_page(page, report) if len(window) > 1
                     else self._ask_in_halves(page, report))
            if reply is None:
                # into the report the moment it's final, so a later page's outage can't erase it
                report.answered_unusably(page.page_number)
            answers.append(Answer([page], reply))
        return answers

    def _ask_together(self, window: list[DocumentPage]) -> _Reply | None:
        try:
            return self._ask(window)
        except openai.APIError as exc:
            if len(window) == 1:
                raise
            log.warning("llm window failed (%s), retrying per page", exc)
            return None

    def _ask_page(self, page: DocumentPage, report: ReadReport,
                  splits: int = MAX_SPLITS) -> _Reply | None:
        reply = self._ask([page])
        return reply if reply is not None else self._ask_in_halves(page, report, splits)

    def _ask_in_halves(self, page: DocumentPage, report: ReadReport,
                       splits: int = MAX_SPLITS) -> _Reply | None:
        """bad json is nearly always a dense page blowing max_tokens mid-object, so ask about
        each half instead. receipts still get checked against the whole page"""
        lines = page.text.splitlines()
        if splits == 0 or len(lines) < 2:
            return None
        mid = len(lines) // 2
        halves = [self._ask_half(page.model_copy(update={"text": "\n".join(part)}), report,
                                 splits - 1)
                  for part in (lines[:mid], lines[mid:])]
        if not all(halves):
            return None  # a half we couldn't read means the page isn't done, so it is retried
        return _Reply(items=[i for h in halves if h for i in h.items])

    def _ask_half(self, half: DocumentPage, report: ReadReport, splits: int) -> _Reply | None:
        # one failed half shouldn't sink the whole document: it leaves just this page unread
        try:
            return self._ask_page(half, report, splits)
        except openai.APIError as exc:
            report.request_failed(half.page_number)
            log.warning("llm failed on half of page %s (%s), skipped", half.page_number, exc)
            return None
