"""one promise, by the id of its workspace row: the one in /promises/<id>"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from ...bootstrap import AppState
from ...services.changes_service import PublicChange
from ...services.preview.image import draw_preview
from ...services.review_service import NothingConfirmed, UnknownPromise
from ..deps import found, get_state, require_review_key
from ..schemas import DoneOut, DoneRequest
from ..views import promise_preview

router = APIRouter(prefix="/api/promises", tags=["promises"])


@router.get("/{promise_id}/changes")
def changes(promise_id: int, limit: int = Query(50, ge=1, le=500),
            state: AppState = Depends(get_state)) -> list[PublicChange]:
    """what changed on its public record, the newest first"""
    return found(state.changes.of_promise(promise_id, limit), f"promise {promise_id}")


@router.post("/{promise_id}/done", dependencies=[Depends(require_review_key)])
def set_done(promise_id: int, req: DoneRequest, state: AppState = Depends(get_state)) -> DoneOut:
    """a reviewer says the whole promise is done, or takes that back"""
    try:
        return DoneOut(done_at=state.review.set_done(promise_id, req.done, req.reason))
    except UnknownPromise as exc:
        raise HTTPException(404, str(exc)) from exc
    except NothingConfirmed as exc:
        raise HTTPException(409, str(exc)) from exc


@router.get("/{promise_id}/preview.png", response_class=Response)
def preview_image(promise_id: int, state: AppState = Depends(get_state)) -> Response:
    """the picture shown with a shared link to it"""
    preview = found(promise_preview(state, str(promise_id)), f"promise {promise_id}")
    # drawing takes a moment, and a result may be corrected: kept for an hour
    return Response(draw_preview(preview), media_type="image/png",
                    headers={"Cache-Control": "public, max-age=3600"})
