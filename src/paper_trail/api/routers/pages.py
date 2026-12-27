"""the app's own addresses. the app routes them in the browser; the server only adds the tags that
sites read to show a shared link"""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

from ...bootstrap import AppState
from ...services.preview.page import with_preview
from ..deps import get_state, site_url
from ..views import promise_preview


class SiteFiles(StaticFiles):
    """the built app's files. an address nobody knows gets the app's page, which says so"""

    async def get_response(self, path: str, scope):
        try:
            response = await super().get_response(path, scope)
        except HTTPException as error:
            # a missing file, or an api route, is no page
            if error.status_code != 404 or scope["path"].startswith(("/api/", "/assets/")):
                raise
            assert self.directory is not None  # always given, in api/app.py
            return FileResponse(Path(self.directory) / "index.html", status_code=404)
        if path.startswith("assets/"):
            # their names change with what is in them. vercel.json says the same for the live site
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


def router_for(index: Path) -> APIRouter:
    """`index` is the built app's index.html"""
    router = APIRouter(include_in_schema=False)

    def html() -> str:
        return index.read_bytes().decode()  # as built: read_text would change its line ends

    @router.api_route("/promises", methods=["GET", "HEAD"])
    @router.api_route("/what-changed", methods=["GET", "HEAD"])
    @router.api_route("/how-it-works", methods=["GET", "HEAD"])
    @router.api_route("/about", methods=["GET", "HEAD"])
    @router.api_route("/login", methods=["GET", "HEAD"])
    @router.api_route("/review", methods=["GET", "HEAD"])
    def page() -> HTMLResponse:
        return HTMLResponse(html())

    # an id that isn't there gets the plain page: the app says so in its own words. so does a
    # promise nobody confirmed yet
    @router.api_route("/promises/{promise_id}", methods=["GET", "HEAD"])
    def promise(promise_id: str, site: str = Depends(site_url),
                state: AppState = Depends(get_state)) -> HTMLResponse:
        preview = promise_preview(state, promise_id)
        return HTMLResponse(with_preview(html(), preview, site) if preview else html())

    return router
