"""one promise, by the id of its workspace row: the one in /promises/<id>"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Response

from ...bootstrap import AppState
from ...services.changes_service import PublicChange
from ...services.preview.image import draw_preview
from ..deps import found, get_state
from ..views import promise_preview

router = APIRouter(prefix="/api/promises", tags=["promises"])


@router.get("/{promise_id}/changes")
def changes(promise_id: int, limit: int = Query(50, ge=1, le=500),
            state: AppState = Depends(get_state)) -> list[PublicChange]:
    """what changed on its public record, the newest first"""
    return found(state.changes.of_promise(promise_id, limit), f"promise {promise_id}")


@router.get("/{promise_id}/preview.png", response_class=Response)
def preview_image(promise_id: int, state: AppState = Depends(get_state)) -> Response:
    """the picture shown with a shared link to it"""
    preview = found(promise_preview(state, str(promise_id)), f"promise {promise_id}")
    # drawing takes a moment, and a result may be corrected: kept for an hour
    return Response(draw_preview(preview), media_type="image/png",
                    headers={"Cache-Control": "public, max-age=3600"})
