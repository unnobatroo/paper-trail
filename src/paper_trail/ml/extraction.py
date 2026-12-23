"""commitment extraction: our llm reads the pages, every answer needs a verbatim receipt

the prompt is here, and LLMExtractor runs the steps: ask about a few pages at a time (asking.py),
then keep only what is really on its page (checking.py)

no llm configured = nothing extracted. the old regex rules only ever matched one city's
layout (see the holdout eval), so they're gone
"""

from __future__ import annotations

import logging
from collections.abc import Generator
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Protocol

from ..domain.models import DocumentPage, PolicyCandidate
from .asking import PageAsker, ReadReport, _Reply
from .checking import AnswerChecker
from .client import ask_json, model_client
from .lang import LanguageProfile

log = logging.getLogger(__name__)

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


PAGE_CHARS = 6000  # per page in the prompt, build_dataset filters labels on it too


def extraction_prompt(profile: LanguageProfile, pages: list[DocumentPage]) -> str:
    """the exact user turn the llm sees, fine-tuning builds its data with this too"""
    body = "\n\n".join(f"--- page {p.page_number} ---\n{p.text[:PAGE_CHARS]}" for p in pages)
    return _PROMPT.format(language=profile.name, pages=body)


# the pages a window finished, and the candidates found on them
Window = tuple[list[DocumentPage], list[PolicyCandidate]]


class Extractor(Protocol):
    """reads pages into candidates: the llm, nothing at all, or either behind a page prefilter"""

    name: str  # ingest checkpoints are per extractor: another model reads every page again
    miss_key: str  # what ingest counts a page's unread runs by, `name` or longer

    def extract_windows(self, pages: list[DocumentPage], report: ReadReport | None = None
                        ) -> Generator[Window]:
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
        # through self at every call, so an eval that swaps _ask to count requests sees them all
        self._asker = PageAsker(lambda pages: self._ask(pages))
        self._checker = AnswerChecker(profile)

    def _ask(self, pages: list[DocumentPage]) -> _Reply | None:
        """one request to the model"""
        return ask_json(self._client, self._model, extraction_prompt(self._profile, pages),
                        _Reply, "policy_candidates", self._max_tokens)

    def extract_windows(self, pages: list[DocumentPage], report: ReadReport | None = None
                        ) -> Generator[Window]:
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
            sent = {pool.submit(self._asker.ask_window, w, report): w for w in windows}
            for done in as_completed(sent):
                answers = done.result()
                finished = [p for answer in answers if answer.reply is not None
                            for p in answer.pages]
                if finished:
                    yield finished, self._checker.candidates(answers, sent[done], report)
        finally:
            pool.shutdown(wait=False, cancel_futures=True)

    def extract(self, pages: list[DocumentPage]) -> list[PolicyCandidate]:
        """every candidate in page order"""
        results = sorted(self.extract_windows(pages), key=lambda r: r[0][0].page_number)
        return [c for _, cands in results for c in cands]


class NoExtractor:
    """no llm configured: ingest still records the document, it just finds nothing"""

    name = miss_key = "none"

    def extract_windows(self, pages: list[DocumentPage], report: ReadReport | None = None
                        ) -> Generator[Window]:
        for page in pages:
            yield [page], []


def get_extractor(base_url: str | None, api_key: str | None, model: str | None,
                  profile: LanguageProfile, window: int = 4,
                  concurrency: int = 1) -> Extractor:
    if base_url and model:
        return LLMExtractor(model_client(base_url, api_key), model, profile, window, concurrency)
    log.warning("no llm configured (LLM_*), ingest will extract nothing")
    return NoExtractor()
