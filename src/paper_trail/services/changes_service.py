"""the public history: what changed on the record, and on which promise"""

from __future__ import annotations

from datetime import datetime

from ..domain.enums import ChangeKind, RelationshipType
from ..domain.models import DomainModel
from ..repositories.evidence import EvidenceRepository
from ..repositories.policy import PolicyRepository
from .metrics_service import MetricsService
from .workspace_service import commitments_of_promises, display_title


class PublicChange(DomainModel):
    """one change as readers see it, the api returns it as is"""

    id: int
    happened_at: datetime
    kind: ChangeKind
    correction: bool  # something already published changed
    # the workspace row's id, the one in /promises/<id>; None = the promise is no longer there
    promise_id: int | None
    promise_title: str
    # None in an entry about the promise as a whole (its done mark)
    source_title: str | None
    source_url: str | None
    progress_report: bool = False  # the source is the municipality's own progress report
    relationship_before: RelationshipType | None
    # None = withdrawn, or added before relationships were recorded here
    relationship_after: RelationshipType | None
    reason: str | None
    # on a "marked as done": a contract behind the promise's direct evidence has since been amended
    # or cancelled
    contract_changed: bool = False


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
        return commitments_of_promises(self._policy.candidates(), self._policy.commitments())

    def _public(self, promises: dict[int, list[int]], commitment_ids: list[int] | None,
                limit: int | None) -> list[PublicChange]:
        promise_of = {c: promise for promise, ids in promises.items() for c in ids}
        changes = self._evidence.changes(commitment_ids, limit)
        changed = set()
        if any(change.kind == ChangeKind.MARKED_DONE for change in changes):
            changed = {promise_of.get(t.commitment.id)
                       for t in MetricsService(self._policy, self._evidence).trail()
                       if t.contract_changed} - {None}
        return [PublicChange(
            **change.model_dump(include={"id", "happened_at", "kind", "source_title", "source_url",
                                         "progress_report", "relationship_before",
                                         "relationship_after", "reason"}),
            correction=change.kind.is_correction,
            promise_id=promise_of.get(change.commitment_id),
            promise_title=display_title(change.commitment_title),
            contract_changed=(change.kind == ChangeKind.MARKED_DONE
                              and promise_of.get(change.commitment_id) in changed),
        ) for change in changes]
