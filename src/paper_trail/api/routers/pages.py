"""the app's own addresses. the app routes them in the browser; the server only adds the tags that
sites read to show a shared link"""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends
from fastapi.responses import HTMLResponse

from ...bootstrap import AppState
from ...services.preview.page import with_preview
from ..deps import get_state, site_url
from ..views import promise_preview


def router_for(index: Path) -> APIRouter:
    """`index` is the built app's index.html"""
    router = APIRouter(include_in_schema=False)

    def html() -> str:
        return index.read_bytes().decode()  # as built: read_text would change its line ends

    @router.api_route("/promises", methods=["GET", "HEAD"])
    def promises() -> HTMLResponse:
        return HTMLResponse(html())

    # an id that isn't there gets the plain page: the app says so in its own words. so does a
    # promise nobody confirmed yet
    @router.api_route("/promises/{promise_id}", methods=["GET", "HEAD"])
    def promise(promise_id: str, site: str = Depends(site_url),
                state: AppState = Depends(get_state)) -> HTMLResponse:
        preview = promise_preview(state, promise_id)
        return HTMLResponse(with_preview(html(), preview, site) if preview else html())

    return router
