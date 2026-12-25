"""rows joined with what a reviewer needs beside them, shared by the list and workspace routes"""

from __future__ import annotations

from ..bootstrap import AppState
from ..domain.models import Commitment, EvidenceLink, PolicyCandidate, saved_id
from ..services.metrics_service import with_effective_flags, with_full_quotes
from ..services.preview.promise import PromisePreview, preview_of
from ..services.workspace_service import Row, build_rows
from .schemas import CandidateView, LinkView


def candidate_views(state: AppState, candidates: list[PolicyCandidate]) -> list[CandidateView]:
    """candidates with their plain-english notes"""
    notes = state.policy.notes("candidate", [saved_id(c.id) for c in candidates])
    return [CandidateView(**c.model_dump(), note=notes.get(c.id)) for c in candidates]


def link_views(state: AppState, links: list[EvidenceLink], lite: bool = False) -> list[LinkView]:
    """links with their evidence, budgets, saved copies and notes; `lite` leaves the long fields
    out. batch lookups, per-link calls turn 500 links into 1000 round trips"""
    ids = sorted({l.evidence_id for l in links})
    ev_map = state.evidence.evidence_many(ids)
    with_effective_flags(state.evidence, ev_map)
    if lite:
        for ev in ev_map.values():
            ev.snippet = ""
            ev.status_excerpt = None
            ev.organisations = []
            ev.locations = []
            ev.dates_mentioned = []
    else:
        with_full_quotes(ev_map, state.profile)
    budget_map = {} if lite else state.evidence.budgets_many(ids)
    copies = state.evidence.source_copies(ids)
    notes = state.policy.notes("link", [saved_id(l.id) for l in links])
    return [
        LinkView(link=l,
                 evidence=(ev := ev_map.get(l.evidence_id)),
                 budgets=(budget_map.get(l.evidence_id, [])
                          if ev else []),
                 saved_copy=copies.get(l.evidence_id),
                 note=notes.get(l.id))
        for l in links
    ]


def workspace_rows(state: AppState, commitments: list[Commitment] | None = None) -> list[Row]:
    """every commitment with its mentions, matches and evidence"""
    if commitments is None:
        commitments = state.policy.commitments()
    return build_rows(candidate_views(state, state.policy.candidates()), commitments,
                      link_views(state, state.evidence.links(), lite=True), state.metrics.trail(),
                      state.profile)


def promise_preview(state: AppState, promise_id: str) -> PromisePreview | None:
    """what a shared link to this promise shows. the id as the address has it, which can be
    anything; None = no such promise, or none a person confirmed"""
    row = next((r for r in workspace_rows(state) if str(r.id) == promise_id), None)
    return preview_of(row, {saved_id(d.id): d for d in state.policy.documents()}) if row else None
