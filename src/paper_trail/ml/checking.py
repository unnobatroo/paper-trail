"""turning the model's answers into candidates: only what quotes its page word for word"""

from __future__ import annotations

import logging

from ..domain.enums import CandidateType
from ..domain.models import PolicyCandidate
from .asking import Answer, ReadReport, _Item
from .lang import LanguageProfile
from .quotes import dedupe, form_row, source_excerpt
from .section_codes import grounded_title

log = logging.getLogger(__name__)

KINDS = {CandidateType.OBJECTIVE, CandidateType.MEASURE, CandidateType.TARGET,
         CandidateType.INDICATOR}


class AnswerChecker:
    def __init__(self, profile: LanguageProfile):
        self._form_labels = profile.form_labels

    def candidates(self, answers: list[Answer], report: ReadReport) -> list[PolicyCandidate]:
        """typed, receipted, deduped candidates from one window's answers"""
        found = []
        for pages, reply in answers:
            if reply is None:
                log.warning("invalid llm json for pages %s, skipped",
                            [p.page_number for p in pages])
                continue
            # only the pages this answer was asked about: the model can name another one
            page_texts = {p.page_number: p.text for p in pages}
            for item in reply.items:
                candidate = self._candidate(item, page_texts, report)
                if candidate:
                    found.append(candidate)
        return dedupe(found)

    def _candidate(self, item: _Item, page_texts: dict[int, str], report: ReadReport
                   ) -> PolicyCandidate | None:
        """the item as a candidate, or None: another kind of thing, a quote that isn't on the
        page it names, a row of a fact sheet, or no title or text"""
        kind = CandidateType(item.type) if item.type in CandidateType else None
        if kind not in KINDS or form_row(item.excerpt, self._form_labels):
            return None
        page_text = page_texts.get(item.page, "")
        receipt = source_excerpt(page_text, item.excerpt)
        if not receipt:
            log.warning("quote not found on page %s (read: %s), item left out: %.200r",
                        item.page, list(page_texts), item.excerpt)
            if item.page in page_texts:
                report.quote_was_missing(item.page)
            return None
        # again as the page has it: the model may have run the label into the next word
        if form_row(receipt, self._form_labels):
            return None
        title, code = grounded_title(item.normalized_title, item.text, page_text)
        # after grounded_title: a title that was only an invented code can end up empty too
        if not title.strip() or not item.text.strip():
            log.warning("item without a title or text on page %s, left out", item.page)
            report.item_was_empty(item.page)
            return None
        return PolicyCandidate(
            document_id=0, suggested_type=kind, text=item.text, normalized_title=title,
            source_page=item.page, code=code, source_excerpt=receipt, excerpt_on_page=True)
