"""the public history: what changed on the record, and on which promise"""

from __future__ import annotations

from datetime import datetime

from ..domain.enums import ChangeKind, RelationshipType
from ..domain.models import DomainModel, saved_id
from ..repositories.evidence import EvidenceRepository
from ..repositories.policy import PolicyRepository
from .workspace_service import build_rows, display_title


class PublicChange(DomainModel):
    """one change as readers see it, the api returns it as is"""

    id: int
    happened_at: datetime
    kind: ChangeKind
    correction: bool  # something already published changed
    # the workspace row's id, the one in /promises/<id>; None = the promise is no longer there
    promise_id: int | None
    promise_title: str
    source_title: str
    source_url: str
    relationship_before: RelationshipType | None
    # None = withdrawn, or added before relationships were recorded here
    relationship_after: RelationshipType | None
    reason: str | None


class ChangesService:
    def __init__(self, policy: PolicyRepository, evidence: EvidenceRepository):
        self._policy = policy
        self._evidence = evidence

    def latest(self, limit: int | None = None) -> list[PublicChange]:
        """the newest first, on every promise"""
        return self._public(self._promises(), None, limit)

    def of_promise(self, promise_id: int, limit: int | None = None) -> list[PublicChange] | None:
        """the newest first, on every commitment of this promise. None = no such promise"""
        promises = self._promises()
        if promise_id not in promises:
            return None
        return self._public(promises, promises[promise_id], limit)

    def _promises(self) -> dict[int, list[int]]:
        """promise id -> its commitments' ids"""
        rows = build_rows(self._policy.candidates(), self._policy.commitments(), [], [])
        return {row.id: [saved_id(c.id) for c in row.commitments] for row in rows}

    def _public(self, promises: dict[int, list[int]], commitment_ids: list[int] | None,
                limit: int | None) -> list[PublicChange]:
        promise_of = {c: promise for promise, ids in promises.items() for c in ids}
        return [PublicChange(
            **change.model_dump(include={"id", "happened_at", "kind", "source_title", "source_url",
                                         "relationship_before", "relationship_after", "reason"}),
            correction=change.kind.is_correction,
            promise_id=promise_of.get(change.commitment_id),
            promise_title=display_title(change.commitment_title),
        ) for change in self._evidence.changes(commitment_ids, limit)]
