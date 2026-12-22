"""turning the model's answers into candidates: only what quotes its page word for word"""

from __future__ import annotations

import logging

from ..domain.enums import CandidateType
from ..domain.models import DocumentPage, PolicyCandidate
from .asking import Answer, _Item
from .lang import LanguageProfile
from .quotes import dedupe, form_row, source_excerpt
from .section_codes import grounded_title

log = logging.getLogger(__name__)

KINDS = {CandidateType.OBJECTIVE, CandidateType.MEASURE, CandidateType.TARGET,
         CandidateType.INDICATOR}


class AnswerChecker:
    def __init__(self, profile: LanguageProfile):
        self._form_labels = profile.form_labels

    def candidates(self, answers: list[Answer], window: list[DocumentPage]
                   ) -> list[PolicyCandidate]:
        """typed, receipted, deduped candidates from one window's answers"""
        page_text = {p.page_number: p.text for p in window}
        found = []
        for pages, reply in answers:
            if reply is None:
                log.warning("invalid llm json for pages %s, skipped",
                            [p.page_number for p in pages])
                continue
            for item in reply.items:
                candidate = self._candidate(item, page_text.get(item.page, ""))
                if candidate:
                    found.append(candidate)
        return dedupe(found)

    def _candidate(self, item: _Item, page_text: str) -> PolicyCandidate | None:
        """the item as a candidate, or None: another kind of thing, a quote that isn't on the
        page it names, or a row of a fact sheet"""
        kind = CandidateType(item.type) if item.type in CandidateType else None
        receipt = source_excerpt(page_text, item.excerpt)
        if kind not in KINDS or not receipt or form_row(receipt, self._form_labels):
            return None
        title, code = grounded_title(item.normalized_title, item.text, page_text)
        return PolicyCandidate(
            document_id=0, suggested_type=kind, text=item.text, normalized_title=title,
            source_page=item.page, code=code, source_excerpt=receipt, excerpt_on_page=True)
