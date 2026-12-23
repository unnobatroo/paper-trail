"""what a shared link says about a promise, for the image and the page's tags alike"""

from __future__ import annotations

import re
from dataclasses import dataclass
from textwrap import shorten

from ...domain.enums import ReviewStatus
from ...domain.models import PolicyCandidate, SourceDocument
from ..workspace_service import Row, display_title

# only what confirmed sources back, in the words of the app's redesign (VERDICTS in
# frontend/src/lib/overview.ts, which says "Evidence of progress" until that is merged).
# every other verdict says something is missing, which can be our own search falling short, and a
# shared picture outlives its correction. so those show neither a result nor how many sources
RESULTS = {"done": "Done, with evidence", "progress": "Evidence found",
           "reported": "The city reports progress"}

# a dotted section number in front of a title ("2.1."), never part of what it says like "CO2"
_SECTION_NUMBER = re.compile(r"^\d+(?:\.\d+)+\.?\s+")
# a title that is only a plan code ("M1.2.2")
_ONLY_CODE = re.compile(r"^[^\W\d_]{0,3}\d+(?:\.\d+)*\.?$")
_LONGEST_TITLE = 300  # characters; a title is a line, not the passage


@dataclass(frozen=True)
class PromisePreview:
    id: int
    title: str
    verdict: str | None  # one of RESULTS, else None
    detail: str  # how many sources back the result, or without one where the promise comes from

    @property
    def result(self) -> str | None:
        return RESULTS.get(self.verdict)

    @property
    def summary(self) -> str:
        """the result and the detail as one line of text"""
        return ". ".join(filter(None, [self.result, self.detail])) + "."


def preview_of(row: Row, documents: dict[int, SourceDocument]) -> PromisePreview | None:
    """None when no person confirmed the promise, a draft isn't ours to spread, or it has no
    words to show"""
    # the mention that speaks for the row: the first a person confirmed
    mention = next((c for c in row.group if c.review_status == ReviewStatus.ACCEPTED), None)
    title = mention and shorten(_title(row.title, mention), _LONGEST_TITLE, placeholder="…")
    if not title:
        return None
    # a picture has no room to say that a contract behind the result was cancelled
    if row.verdict in RESULTS and not row.contract_changed:
        verdict = row.verdict
        # not row.evidence: that also counts the sources confirmed as unrelated
        sources = sum(r.is_evidence for t in row.trail for r in t.relationships)
        detail = f"{sources} confirmed source{'' if sources == 1 else 's'}"
    else:
        verdict = None
        # the page first: a long title gets shortened in the picture
        detail = f"Page {mention.source_page} of {documents[mention.document_id].title}"
    return PromisePreview(row.id, title, verdict, detail)


def _title(title: str, mention: PolicyCandidate) -> str:
    """the title as the app shows it (rowCleanTitle in frontend/src/lib/rows.ts): without its plan
    code, and when it is nothing but a code, the quote instead"""
    title = display_title(title)
    if not title or _ONLY_CODE.match(title):
        return display_title(mention.source_excerpt) or title
    if mention.code and title.lower().startswith(mention.code.lower()):
        return title[len(mention.code):].lstrip(".: ") or title
    return _SECTION_NUMBER.sub("", title)
