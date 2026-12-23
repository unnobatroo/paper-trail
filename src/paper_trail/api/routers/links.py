"""review the suggested commitment <-> evidence links"""

from __future__ import annotations

from fastapi import APIRouter, Depends

from ...bootstrap import AppState
from ...domain.enums import ReviewStatus
from ..deps import found, get_state, queue_copies, require_review_key
from ..schemas import BulkLinksRequest, LinkDecisionRequest, LinkView
from ..views import link_views

router = APIRouter(prefix="/api/links", tags=["links"])


@router.get("")
def links(status: ReviewStatus | None = None,
          commitment_id: int | None = None,
          lite: bool = False,
          state: AppState = Depends(get_state)) -> list[LinkView]:
    rows = (state.evidence.links_for(commitment_id)
            if commitment_id is not None
            else state.evidence.links(status))
    if commitment_id is not None and status is not None:
        rows = [l for l in rows if l.review_status == status]
    return link_views(state, rows, lite)


@router.get("/{link_id}")
def link(link_id: int,
         state: AppState = Depends(get_state)) -> LinkView:
    row = found(state.evidence.link(link_id), f"link {link_id}")
    return link_views(state, [row])[0]


@router.post("/{link_id}/decide",
             dependencies=[Depends(require_review_key)])
def decide(link_id: int, req: LinkDecisionRequest,
           state: AppState = Depends(get_state)) -> dict:
    found(state.evidence.link(link_id), f"link {link_id}")
    if req.decision == "accept":
        state.review.accept_link(link_id, req.relationship, req.reason)
        queue_copies(state, [link_id])
    else:
        state.review.reject_link(link_id, req.reason)
    return {"ok": True}


@router.post("/bulk", dependencies=[Depends(require_review_key)])
def bulk(req: BulkLinksRequest,
         state: AppState = Depends(get_state)) -> dict:
    done = {
        "accepted": state.review.accept_links(req.accept, req.relationships),
        "rejected": state.review.reject_links(req.reject),
    }
    queue_copies(state, req.accept)
    return done
