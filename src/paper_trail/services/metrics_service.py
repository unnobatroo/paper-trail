"""trail rollups: what each commitment has, what's missing"""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime

from pydantic import Field

from ..domain.enums import BudgetKind, EvidenceFlag, RelationshipType, ReviewStatus, Status
from ..domain.models import BudgetRecord, Commitment, DomainModel, EvidenceItem, SourceCopy
from ..ml.accountability import FinancialAuditor, PassageAuditor
from ..ml.entities import classify_status
from ..ml.lang import LanguageProfile
from ..repositories.evidence import EvidenceRepository
from ..repositories.policy import PolicyRepository


def with_effective_flags(store: EvidenceRepository, ev_map: dict[int, EvidenceItem]) -> None:
    """regression warnings come from artifacts other passages changed, add on read"""
    artifacts = store.artifacts_many(sorted(ev_map))
    for ev_id, ev in ev_map.items():
        ev.flags = PassageAuditor.effective_flags(ev, artifacts.get(ev_id, []))


def with_full_quotes(ev_map: dict[int, EvidenceItem], profile: LanguageProfile) -> None:
    """a quote saved before dates and lists were told from sentences breaks off or runs on: cut
    it again from the passage, on read"""
    for ev in ev_map.values():
        if ev.status_excerpt:
            status, quote = classify_status(ev.snippet, profile)
            if quote and status == ev.status_hint:
                ev.status_excerpt = quote


def _dedupe(budgets) -> list[BudgetRecord]:
    """same figure gets quoted all over a report, keep one per (wording, kind, source)"""
    return list({(b.amount_raw, b.currency, b.kind, b.source_url): b
                 for b in reversed(list(budgets))}.values())[::-1]


# lifecycle only, budget/background evidence never bumps status
_STATUS_ORDER = [
    Status.UNKNOWN,
    Status.ANNOUNCED,
    Status.PLANNED,
    Status.IN_PREPARATION,
    Status.IN_IMPLEMENTATION,
    Status.COMPLETED,
]


class TrailRow(DomainModel):
    """a commitment + everything verified about it, the api returns it as is"""

    commitment: Commitment
    evidence: list[EvidenceItem] = Field(default_factory=list)
    relationships: list[RelationshipType] = Field(default_factory=list)
    # the decision on each, in step with `evidence`: what POST /api/links/{id}/decide corrects
    link_ids: list[int] = Field(default_factory=list)
    # when a person confirmed each, in step with `evidence`; None = before dates were recorded
    confirmed_at: list[datetime | None] = Field(default_factory=list)
    # the copy kept of each, in step with `evidence`; None = none was made
    saved_copies: list[SourceCopy | None] = Field(default_factory=list)
    budgets: list[BudgetRecord] = Field(default_factory=list)
    status: Status = Status.UNKNOWN
    status_excerpt: str | None = None
    gaps: list[str] = Field(default_factory=list)
    # money accepted evidence proves, one entry per state, never a sum
    financial_states: list[BudgetKind] = Field(default_factory=list)
    financially_executed: bool = False
    findings: list[str] = Field(default_factory=list)
    # a contract or project behind its direct evidence was later amended or cancelled
    contract_changed: bool = False


class MetricsService:
    def __init__(self, policy: PolicyRepository, evidence: EvidenceRepository,
                 profile: LanguageProfile | None = None):
        self._policy = policy
        self._evidence = evidence
        self._profile = profile or LanguageProfile.empty()
        self._money = FinancialAuditor(self._profile)

    def trail(self) -> list[TrailRow]:
        # batch reads, per-link lookups = hundreds of queries per trail view
        links = self._evidence.links()
        ev_ids = sorted({l.evidence_id for l in links})
        ev_map = self._evidence.evidence_many(ev_ids)
        with_effective_flags(self._evidence, ev_map)
        with_full_quotes(ev_map, self._profile)
        budget_map = self._evidence.budgets_many(ev_ids)
        copies = self._evidence.source_copies(ev_ids)

        by_commit: dict[int, list] = defaultdict(list)
        for link in links:
            by_commit[link.commitment_id].append(link)

        rows = []
        for com in self._policy.commitments():
            accepted = [
                l for l in by_commit.get(com.id, [])
                if l.review_status == ReviewStatus.ACCEPTED
            ]
            # pair by id, zip() quietly misaligns on a missing row
            pairs = [(l, e) for l in accepted
                     if (e := ev_map.get(l.evidence_id)) is not None]
            items = [e for _, e in pairs]
            budgets = _dedupe(
                b for e in items for b in budget_map.get(e.id, []))
            # only reviewer-confirmed direct implementation moves status
            direct = [
                e for l, e in pairs
                if (l.relationship or l.suggested_relationship)
                   == RelationshipType.DIRECT_IMPLEMENTATION
            ]
            # a later amendment/cancellation means the old "done" doesn't get to stand
            regressed = [e for e in direct if EvidenceFlag.REGRESSION_WARNING in e.flags]
            status, excerpt = self._best_status(
                [e for e in direct if e not in regressed])
            money = self._money.summarize(budgets, items)
            findings = list(money.findings)
            if regressed:
                findings.append(
                    "A contract or project behind the implementation evidence was later "
                    "amended or cancelled: " + ", ".join(e.title for e in regressed) + ".")
            rows.append(TrailRow(
                commitment=com,
                evidence=items,
                relationships=[l.relationship or l.suggested_relationship for l, _ in pairs],
                link_ids=[l.id for l, _ in pairs],
                confirmed_at=[l.decided_at for l, _ in pairs],
                saved_copies=[copies.get(e.id) for e in items],
                budgets=budgets,
                status=status,
                status_excerpt=excerpt,
                gaps=self._gaps(com, budgets, direct),
                financial_states=money.states,
                financially_executed=money.executed,
                findings=findings,
                contract_changed=bool(regressed),
            ))
        return rows

    def _gaps(self, com: Commitment, budgets: list[BudgetRecord],
              direct: list[EvidenceItem]) -> list[str]:
        gaps = []
        if not direct:
            gaps.append("No implementation evidence found yet.")
        elif com.done_at is None:
            gaps.append("Not confirmed as done.")
        if not budgets:
            gaps.append("No confirmed budget found.")
        return gaps

    @staticmethod
    def _best_status(items: list[EvidenceItem]) -> tuple[Status, str | None]:
        ranked = [e for e in items if e.status_hint in _STATUS_ORDER]
        if not ranked:
            return Status.UNKNOWN, None
        # max keeps the first of equals, so a tie goes to the earlier evidence
        best = max(ranked, key=lambda e: _STATUS_ORDER.index(e.status_hint))
        if best.status_hint == Status.UNKNOWN:
            return Status.UNKNOWN, None
        return best.status_hint, best.status_excerpt
