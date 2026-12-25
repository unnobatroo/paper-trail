"""which items still wait for a person and have no plain-english note yet"""

from __future__ import annotations

from ...domain.enums import ReviewStatus
from ...domain.models import saved_id
from ...ml.notes import Item, candidate_item, link_item
from ...repositories.evidence import EvidenceRepository
from ...repositories.policy import PolicyRepository


def candidates_to_note(policy: PolicyRepository, redo: bool) -> list[Item]:
    """the unreviewed candidates. `redo` takes the ones that have a note too"""
    waiting = policy.candidates(ReviewStatus.UNREVIEWED)
    noted = set() if redo else set(policy.notes("candidate", [saved_id(c.id) for c in waiting]))
    return [("candidate", saved_id(c.id), candidate_item(c)) for c in waiting if c.id not in noted]


def links_to_note(policy: PolicyRepository, evidence: EvidenceRepository,
                  redo: bool) -> list[Item]:
    """the unreviewed links, each with its commitment and its passage"""
    waiting = evidence.links(ReviewStatus.UNREVIEWED)
    noted = set() if redo else set(policy.notes("link", [saved_id(link.id) for link in waiting]))
    todo = [link for link in waiting if link.id not in noted]
    passages = evidence.evidence_many([link.evidence_id for link in todo])
    commitments = {c.id: c for c in policy.commitments()}
    return [("link", saved_id(link.id), link_item(commitments[link.commitment_id],
                                                  passages[link.evidence_id]))
            for link in todo
            if link.evidence_id in passages and link.commitment_id in commitments]
