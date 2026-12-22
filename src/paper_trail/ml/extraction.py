"""commitment extraction: our llm reads the pages, every answer needs a verbatim receipt

no llm configured = nothing extracted. the old regex rules only ever matched one city's
layout (see the holdout eval), so they're gone
"""

from __future__ import annotations

import logging
import re
import threading
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from typing import Protocol

import openai
from pydantic import BaseModel, ConfigDict, Field

from ..domain.enums import CandidateType
from ..domain.models import DocumentPage, PolicyCandidate
from .client import ask_json, model_client
from .lang import LanguageProfile

log = logging.getLogger(__name__)

KINDS = {CandidateType.OBJECTIVE, CandidateType.MEASURE, CandidateType.TARGET,
         CandidateType.INDICATOR}

_PROMPT = """You are extracting policy commitments from a municipal
strategy document written in {language}. From the pages below, return ONLY
JSON of the form {{"items": [...]}} where each item is:
  type: one of objective | measure | target | indicator
  normalized_title: short plain name of the commitment. if the document prints a code
    in front of it, keep that code exactly as printed, never invent or reuse one
  text: the commitment in one or two sentences
  page: the N from the "--- page N ---" marker above the text you quote
  excerpt: one short verbatim quote from that page supporting it
Numbered or coded headings are objectives
or measures too. Do NOT report: background or situation analysis, vision statements,
SWOT lists, opinions from residents or partners (surveys, feedback tables), and
funding programmes or laws of other bodies (EU, state) that the municipality only
describes. Rules: only report what the text actually says; never invent
targets, dates or bodies; if unsure, omit the item. Write titles in {language}
as in the source.

Example (made up, not from these pages). Page text: "3.4 Green roofs on schools.
Install green roofs on four primary schools by 2027."
Item: {{"type": "measure", "normalized_title": "3.4 Green roofs on schools",
"text": "Green roofs go on four primary schools by 2027.", "page": 1,
"excerpt": "Install green roofs on four primary schools by 2027."}}

PAGES:
{pages}
"""


def source_excerpt(page_text: str, excerpt: str) -> str | None:
    """the excerpt as it really sits on the page, or None. whitespace doesn't count: pdf text
    has spaces mid-word ("bizonyít ékalapú", "létr e") and models quote the clean word"""
    want = "".join(excerpt.split())
    if not want:
        return None
    # page chars minus whitespace, plus where each one sits in the real text
    at = [i for i, ch in enumerate(page_text) if not ch.isspace()]
    start = "".join(page_text[i] for i in at).find(want)
    if start < 0:
        return None
    return page_text[at[start]:at[start + len(want) - 1] + 1]


PAGE_CHARS = 6000  # per page in the prompt, build_dataset filters labels on it too


def extraction_prompt(profile: LanguageProfile, pages: list[DocumentPage]) -> str:
    """the exact user turn the llm sees, fine-tuning builds its data with this too"""
    body = "\n\n".join(f"--- page {p.page_number} ---\n{p.text[:PAGE_CHARS]}" for p in pages)
    return _PROMPT.format(language=profile.name, pages=body)


# leading section code the prompt asks the model to keep: "M1.2", "Ks1", "Má-1", "Ü-3"
# or a dotted number ("1.01"); one dot minimum so a bare year isn't a code. letters of any
# script ([^\W\d_]); their case is checked in lead_code, since re has no \p{Lu}
_CODE = re.compile(
    r"^(?:(([^\W\d_]{1,4})(?:-| )?\d+(?:\.\d+)*)(?=[\s:.)\-]|$)"
    # bare dotted number only before a heading: "1.01 Carbon", not "1.5 million"
    r"|(\d+(?:\.\d+)+)(?=\s+([^\W\d_])))")


def lead_code(title: str) -> str | None:
    m = _CODE.match(title.strip())
    if not m:
        return None
    if m.group(1):
        code, letters = m.group(1).rstrip("."), m.group(2)
        if code[len(letters):].startswith(" "):
            # spaced, as Münster writes them ("BS 1.3", "MOB 5", "AuW 4"): two capitals or
            # more and a small number. "EU 2030" is a year, "Ab 3 Jahren" a phrase
            number = code[len(letters):].strip()
            capitals = sum(ch.isupper() for ch in letters)
            if letters[0].isupper() and capitals >= 2 and len(number.split(".")[0]) <= 2:
                return code
            return None
        # a cased first letter is a capital and later cased ones small: "Má-1" is a code,
        # "MÁ1", "CO2" or "ma1" isn't. a script without case ("中1.2") has nothing to check
        first, rest = letters[0], letters[1:]
        if _cased(first) and not first.isupper():
            return None
        if any(_cased(ch) and not ch.islower() for ch in rest):
            return None
        return code
    # the heading after a dotted number starts with a capital; a heading in a script without
    # case can't be told from a quantity ("1.5 万棵树"), so it isn't taken for one
    return m.group(3).rstrip(".") if m.group(4).isupper() else None


def _cased(ch: str) -> bool:
    return ch.lower() != ch.upper()


def grounded_title(title: str, text: str, page_text: str) -> tuple[str, str | None]:
    """title + its code, minus a code the page never prints. the model likes to invent
    "M1.01" for "1.01", or reuse codes from training docs, same rule as receipts"""
    code = lead_code(title)
    if code is None or "".join(code.split()) in "".join(page_text.split()):
        return title, code
    rest = title.strip()[len(code):].lstrip(" :.-–")
    return (rest or text[:120]), None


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


def form_row(quote: str, labels: tuple[str, ...]) -> bool:
    """fact-sheet row ("Időtáv 2021-2030", "Felelős: Jegyző", "célkitűzés kódja Ms-1.3"):
    starts with a label, or is labels + codes + numbers with barely any words left"""
    low = " ".join(quote.casefold().split()).lstrip("•-–* :")
    # whole words: "forrás" is a label, "forrásokat biztosít" is a commitment
    words = {label: re.compile(rf"(?<!\w){re.escape(label)}(?!\w)") for label in labels}
    hits = [label for label, rx in words.items() if rx.search(low)]
    if not hits:
        return False
    if any(words[label].match(low) for label in hits):
        return True
    for label in sorted(hits, key=len, reverse=True):
        low = words[label].sub(" ", low)
    return len(re.findall(r"[^\W\d_]{3,}", low)) < 4


def squash(text: str) -> str:
    return " ".join(text.split())


def norm(text: str) -> str:
    """casefolded words only, for comparing quotes and titles"""
    return re.sub(r"\W+", " ", text.casefold()).strip()


def same_passage(a: str, b: str) -> bool:
    """two quotes of the same text: a long shared run, not a stray "a város" or two.
    numbers decide: "200 fa" and "500 fa" are two commitments however alike the rest is,
    and a number-free quote isn't the same passage as one carrying a quantity"""
    a, b = sorted((norm(a), norm(b)), key=len)
    in_short, in_long = set(re.findall(r"\d+", a)), set(re.findall(r"\d+", b))
    if not a or not b or not in_short <= in_long or (in_long and not in_short):
        return False
    run = SequenceMatcher(None, a, b, autojunk=False).find_longest_match().size
    return run >= 20 and run >= 0.5 * len(a)


def dedupe(cands: list[PolicyCandidate]) -> list[PolicyCandidate]:
    # same page, same quoted passage = same commitment twice (window + half retries,
    # heading + body). first one wins, like langextract's multi-pass merge
    out: list[PolicyCandidate] = []
    for c in cands:
        if not any(k.source_page == c.source_page
                   and same_passage(k.source_excerpt, c.source_excerpt) for k in out):
            out.append(c)
    return out


@dataclass
class ReadReport:
    """what one read of a document learned about its pages, for ingest's miss count. one per
    ingest call: in-process jobs share the extractor, so the report can't live on it"""
    unread: set[int] = field(default_factory=set)  # answered, unusably
    api_failed: set[int] = field(default_factory=set)  # a request failed: nothing known
    _lock: threading.Lock = field(default_factory=threading.Lock, repr=False)

    def answered_unusably(self, page: int) -> None:
        with self._lock:
            self.unread.add(page)

    def request_failed(self, page: int) -> None:
        with self._lock:
            self.api_failed.add(page)

    def missed(self) -> set[int]:
        """pages that count toward giving up: answered unusably, never for want of a server"""
        with self._lock:
            return self.unread - self.api_failed


# the pages a window finished, and the candidates found on them
Window = tuple[list[DocumentPage], list[PolicyCandidate]]


class Extractor(Protocol):
    """reads pages into candidates: the llm, nothing at all, or either behind a page prefilter"""

    name: str  # ingest checkpoints are per extractor: another model reads every page again
    miss_key: str  # what ingest counts a page's unread runs by, `name` or longer

    def extract_windows(self, pages: list[DocumentPage], report: ReadReport | None = None
                        ) -> Iterator[Window]:
        """each window as it finishes. a page left out of every window wasn't read, and `report`
        says whether that was its answer's fault or the server's"""
        ...


class LLMExtractor:
    """any openai-style /chat/completions endpoint, json-schema constrained"""

    def __init__(self, client, model: str, profile: LanguageProfile, window: int = 4,
                 concurrency: int = 1, max_tokens: int = 2048):
        self._client = client
        self._model = model
        self._profile = profile
        self._window = max(1, window)
        # parallel windows so the server batches them on the gpu
        self._concurrency = max(1, concurrency)
        # set it ourselves, a server default can chop the json mid-object
        self._max_tokens = max_tokens
        self.name = f"llm:{model}"
        # a new max_tokens or window deserves a fresh try
        self.miss_key = f"{self.name}/{max_tokens}/{self._window}"

    def _ask(self, pages: list[DocumentPage]) -> _Reply | None:
        return ask_json(self._client, self._model, extraction_prompt(self._profile, pages),
                        _Reply, "policy_candidates", self._max_tokens)

    def _ask_window(self, window: list[DocumentPage], report: ReadReport
                    ) -> list[tuple[list[DocumentPage], _Reply | None]]:
        """a window, or page by page when it fails, one bad answer can't lose four pages. a
        page's unusable answer goes into the report the moment it's final, so a later page's
        outage can't erase it"""
        try:
            reply = self._ask(window)
        except openai.APIError as exc:
            if len(window) == 1:
                raise
            log.warning("llm window failed (%s), retrying per page", exc)
            reply = None
        if reply is None and len(window) > 1:
            answers = []
            for p in window:
                answer = self._ask_page(p, report)
                if answer is None:
                    report.answered_unusably(p.page_number)
                answers.append(([p], answer))
            return answers
        if reply is None:
            answer = self._ask_page(window[0], report, failed=True)
            if answer is None:
                report.answered_unusably(window[0].page_number)
            return [(window, answer)]
        return [(window, reply)]

    def _ask_page(self, page: DocumentPage, report: ReadReport, depth: int = 2,
                  failed: bool = False) -> _Reply | None:
        """one page; bad json is nearly always a dense page blowing max_tokens mid-object,
        so ask about each half instead. receipts still get checked against the whole page"""
        reply = None if failed else self._ask([page])
        lines = page.text.splitlines()
        if reply is not None or depth == 0 or len(lines) < 2:
            return reply
        mid = len(lines) // 2
        halves = [self._ask_half(page.model_copy(update={"text": "\n".join(part)}), report,
                                 depth - 1)
                  for part in (lines[:mid], lines[mid:])]
        if not all(halves):
            return None  # a half we couldn't read means the page isn't done, so it is retried
        return _Reply(items=[i for h in halves for i in h.items])

    def _ask_half(self, half: DocumentPage, report: ReadReport, depth: int) -> _Reply | None:
        # one failed half shouldn't sink the whole document: it leaves just this page unread
        try:
            return self._ask_page(half, report, depth)
        except openai.APIError as exc:
            report.request_failed(half.page_number)
            log.warning("llm failed on half of page %s (%s), skipped", half.page_number, exc)
            return None

    def extract_windows(self, pages: list[DocumentPage], report: ReadReport | None = None
                        ) -> Iterator[Window]:
        """(pages finished, their candidates) as each window completes, `concurrency` of them
        in flight the whole time, so ingest can checkpoint pages while the gpu stays busy.
        a page whose answer was unusable (bad json after splitting, a failed half) is left
        out, so it isn't checkpointed and the next run reads it again; a valid empty answer
        is finished. http errors re-raise; once the caller stops listening the windows not
        yet sent are dropped"""
        report = report if report is not None else ReadReport()
        windows = [pages[i:i + self._window] for i in range(0, len(pages), self._window)]
        pool = ThreadPoolExecutor(self._concurrency)
        try:
            sent = {pool.submit(self._ask_window, w, report): w for w in windows}
            for done in as_completed(sent):
                answers = done.result()
                finished = [p for scope, reply in answers if reply is not None for p in scope]
                if finished:
                    yield finished, self._candidates(answers, sent[done])
        finally:
            pool.shutdown(wait=False, cancel_futures=True)

    def extract(self, pages: list[DocumentPage]) -> list[PolicyCandidate]:
        """every candidate in page order"""
        results = sorted(self.extract_windows(pages), key=lambda r: r[0][0].page_number)
        return [c for _, cands in results for c in cands]

    def _candidates(self, answers: list[tuple[list[DocumentPage], _Reply | None]],
                    pages: list[DocumentPage]) -> list[PolicyCandidate]:
        """typed, receipted, deduped candidates from one window's answers"""
        text = {p.page_number: p.text for p in pages}
        out = []
        for scope, reply in answers:
            if reply is None:
                log.warning("invalid llm json for pages %s, skipped",
                            [p.page_number for p in scope])
                continue
            for item in reply.items:
                kind = CandidateType(item.type) if item.type in CandidateType else None
                receipt = source_excerpt(text.get(item.page, ""), item.excerpt)
                if kind in KINDS and receipt and not form_row(receipt,
                                                              self._profile.form_labels):
                    title, code = grounded_title(item.normalized_title, item.text,
                                                 text[item.page])
                    out.append(PolicyCandidate(
                        document_id=0, suggested_type=kind, text=item.text,
                        normalized_title=title, source_page=item.page, code=code,
                        source_excerpt=receipt, excerpt_on_page=True))
        return dedupe(out)


class NoExtractor:
    """no llm configured: ingest still records the document, it just finds nothing"""

    name = miss_key = "none"

    def extract_windows(self, pages: list[DocumentPage], report: ReadReport | None = None
                        ) -> Iterator[Window]:
        for page in pages:
            yield [page], []


def get_extractor(base_url: str | None, api_key: str | None, model: str | None,
                  profile: LanguageProfile, window: int = 4,
                  concurrency: int = 1) -> Extractor:
    if base_url and model:
        return LLMExtractor(model_client(base_url, api_key), model, profile, window, concurrency)
    log.warning("no llm configured (LLM_*), ingest will extract nothing")
    return NoExtractor()
