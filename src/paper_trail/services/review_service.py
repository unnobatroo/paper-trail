"""human review, the only road from pipeline output to the trail"""

from __future__ import annotations

from datetime import datetime

from ..domain.enums import CandidateType, RelationshipType, ReviewStatus
from ..domain.models import Commitment, PolicyCandidate, saved_id
from ..ml.accountability import PassageAuditor
from ..ml.lang import LanguageProfile
from ..repositories.evidence import EvidenceRepository
from ..repositories.policy import PolicyRepository
from .workspace_service import commitments_of_promises, display_title

# what a commitment inherits from its candidate as is
_CARRIED = {"code", "responsible_org", "timeframe", "deadline_year", "unit", "target_value",
            "source_page"}


def _same_commitment(title: str, kind: CandidateType) -> tuple[str, str]:
    """what makes two commitments one: the title as shown (any case, any spacing) and the kind,
    the same key the workspace groups mentions into rows by"""
    return " ".join(display_title(title).lower().split()), kind.value


class UnknownJurisdiction(ValueError):
    """a code the language profile doesn't have"""


class UnknownPromise(ValueError):
    """no promise has this id"""


class NothingConfirmed(ValueError):
    """a promise without a source confirmed as direct evidence can't be marked as done"""


class ReviewService:
    def __init__(self, policy: PolicyRepository, evidence: EvidenceRepository,
                 profile: LanguageProfile | None = None):
        self._policy = policy
        self._evidence = evidence
        self._auditor = PassageAuditor(profile or LanguageProfile.empty())

    def _receipted(self, candidate_id: int) -> PolicyCandidate:
        cand = self._policy.candidate(candidate_id)
        if cand is None:
            raise ValueError(f"unknown candidate {candidate_id}")
        if cand.excerpt_on_page is not True or not cand.source_excerpt.strip():
            raise ValueError(f"candidate {candidate_id} has no verified source receipt")
        return cand

    def accept_candidate(self, candidate_id: int, kind: CandidateType | None = None,
                         title: str | None = None, parent_id: int | None = None) -> int:
        """the commitment this mention confirms. a passage the strategy repeats is one commitment:
        a mention with the title and kind of one already confirmed becomes another source of it"""
        cand = self._receipted(candidate_id)
        title = title or cand.normalized_title
        kind = kind or cand.suggested_type
        same = _same_commitment(title, kind)
        existing = next((c for c in self._policy.commitments(kind)
                         if _same_commitment(c.title, c.kind) == same), None)
        if existing is not None:
            self._policy.set_candidate_status(candidate_id, ReviewStatus.ACCEPTED)
            return saved_id(existing.id)
        cid = self._policy.add_commitment(Commitment(
            **cand.model_dump(include=_CARRIED), candidate_id=cand.id, parent_id=parent_id,
            kind=kind, title=title, summary=cand.text,
            # owner guessed from the wording, the reviewer can change it
            asset_owner_jurisdiction=self._auditor.jurisdiction(f"{title} {cand.text}")))
        self._policy.set_candidate_status(candidate_id, ReviewStatus.ACCEPTED)
        return cid

    def reject_candidate(self, candidate_id: int) -> None:
        self._policy.set_candidate_status(candidate_id, ReviewStatus.REJECTED)

    def confirm_candidates(self, candidate_ids: list[int]) -> int:
        """batch confirm with the suggested type/title, all receipts checked before any write"""
        for cid in candidate_ids:
            self._receipted(cid)
        for cid in candidate_ids:
            self.accept_candidate(cid)
        return len(candidate_ids)

    def reject_candidates(self, candidate_ids: list[int]) -> int:
        for cid in candidate_ids:
            self.reject_candidate(cid)
        return len(candidate_ids)

    def reject_all_pending(self) -> int:
        return self.reject_candidates([saved_id(c.id) for c in self.queue()])

    def queue(self) -> list[PolicyCandidate]:
        return self._policy.candidates(ReviewStatus.UNREVIEWED)

    def set_jurisdiction(self, commitment_id: int, jurisdiction: str) -> None:
        """reviewer fixes who owns the asset, that changes where evidence gets searched"""
        if jurisdiction not in self._auditor.jurisdiction_codes:
            raise UnknownJurisdiction(
                f"unknown jurisdiction {jurisdiction!r}: the language profile has "
                f"{', '.join(self._auditor.jurisdiction_codes)}")
        if self._policy.commitment(commitment_id) is None:
            raise ValueError(f"unknown commitment {commitment_id}")
        self._policy.set_commitment_jurisdiction(commitment_id, jurisdiction)

    def set_done(self, promise_id: int, done: bool, reason: str | None = None) -> datetime | None:
        """a person says the whole promise is done, or takes that back. gives the mark's date"""
        promises = self._promises()
        if promise_id not in promises:
            raise UnknownPromise(f"unknown promise {promise_id}")
        done_at = self._evidence.set_done(promises[promise_id], done, reason)
        if done and done_at is None:
            raise NothingConfirmed("confirm a source as direct evidence first")
        return done_at

    def _promises(self) -> dict[int, list[int]]:
        """promise id -> its commitments' ids"""
        return commitments_of_promises(self._policy.candidates(), self._policy.commitments())

    def _decide(self, link_ids: list[int], status: ReviewStatus,
                relationships: dict[int, RelationshipType] | None = None,
                reason: str | None = None) -> int:
        """save the same decision on each, knowing which commitments share a promise's done mark"""
        promises = self._promises().values() if link_ids else []
        promise_of = {commitment: ids for ids in promises for commitment in ids}
        for lid in link_ids:
            link = self._evidence.link(lid)
            if link is None:
                if status == ReviewStatus.REJECTED:
                    continue  # gone already
                raise ValueError(f"unknown link {lid}")
            self._evidence.decide_link(lid, status, (relationships or {}).get(lid), reason,
                                       promise_of.get(link.commitment_id))
        return len(link_ids)

    def accept_link(self, link_id: int, relationship: RelationshipType | None = None,
                    reason: str | None = None) -> None:
        """accepted again without a relationship, it keeps the one a person chose before"""
        self._decide([link_id], ReviewStatus.ACCEPTED,
                     {link_id: relationship} if relationship else None, reason)

    def reject_link(self, link_id: int, reason: str | None = None) -> None:
        self._decide([link_id], ReviewStatus.REJECTED, reason=reason)

    def accept_links(self, link_ids: list[int],
                     relationships: dict[int, RelationshipType] | None = None) -> int:
        """batch accept, each keeps its suggested relationship unless overridden"""
        return self._decide(link_ids, ReviewStatus.ACCEPTED, relationships)

    def reject_links(self, link_ids: list[int]) -> int:
        return self._decide(link_ids, ReviewStatus.REJECTED)
