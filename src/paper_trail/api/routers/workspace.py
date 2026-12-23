"""The review workspace: every commitment with what needs doing next, filtered on the server."""

from __future__ import annotations

from collections import Counter

from fastapi import APIRouter, Depends, Query

from ...bootstrap import AppState
from ...domain.models import saved_id
from ...services.workspace_service import build_rows, matches_filter, stage_counts
from ..deps import get_state
from ..schemas import WorkspaceOut, WorkspaceRow
from ..views import candidate_views, link_views

router = APIRouter(prefix="/api/workspace", tags=["workspace"])


@router.get("")
def workspace(stage: str = "all", kind: str = Query("all", alias="type"), q: str = "",
              headings: bool = False,
              state: AppState = Depends(get_state)) -> WorkspaceOut:
    """Return the commitments that match the stage, type and search filters.

    Mentions that are only a heading are left out unless `headings` is set; `hidden_headings`
    says how many of each kind matched the filters. `stage_counts` covers every commitment
    shown either way, so the stage buttons keep their numbers while you filter.
    """
    coms = state.policy.commitments()
    rows = build_rows(candidate_views(state, state.policy.candidates()), coms,
                      link_views(state, state.evidence.links(), lite=True), state.metrics.trail(),
                      state.profile)
    shown = [r for r in rows if matches_filter(r, stage, kind, q, headings)]
    listed = rows if headings else [r for r in rows if not r.heading]
    return WorkspaceOut(
        rows=[WorkspaceRow(**vars(r)) for r in shown],
        stage_counts=stage_counts(listed),
        hidden_headings={} if headings else dict(Counter(
            r.kind for r in rows if r.heading and matches_filter(r, stage, kind, q, True))),
        commitments=coms,
        documents={saved_id(d.id): d.url for d in state.policy.documents() if d.url})
