"""what changed on the public record, as data and as a feed"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Response

from ...bootstrap import AppState
from ...services.changes_feed import atom_feed
from ...services.changes_service import PublicChange
from ..deps import found, get_state, site_url

router = APIRouter(prefix="/api", tags=["changes"])


@router.get("/changes")
def changes(limit: int = Query(50, ge=1, le=500),
            state: AppState = Depends(get_state)) -> list[PublicChange]:
    """the newest first"""
    return state.changes.latest(limit)


@router.get("/promises/{promise_id}/changes")
def promise_changes(promise_id: int, limit: int = Query(50, ge=1, le=500),
                    state: AppState = Depends(get_state)) -> list[PublicChange]:
    """the newest first, for the workspace row with this id"""
    return found(state.changes.of_promise(promise_id, limit), f"promise {promise_id}")


@router.get("/feed.xml", response_class=Response)
def feed(site: str = Depends(site_url), state: AppState = Depends(get_state)) -> Response:
    """the same as an Atom feed, one entry per promise per day"""
    return Response(atom_feed(state.changes.latest(), site, state.settings.deployment),
                    media_type="application/atom+xml")
