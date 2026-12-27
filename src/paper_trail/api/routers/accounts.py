"""logging in and out"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from ...bootstrap import AppState
from ...repositories.accounts import LOGIN_LASTS, MAX_TRIES, WAIT
from ..deps import LOGIN_COOKIE, get_state, site_url
from ..schemas import LoginRequest

router = APIRouter(prefix="/api", tags=["accounts"])


@router.post("/login", status_code=204)
def log_in(req: LoginRequest, response: Response, state: AppState = Depends(get_state),
           site: str = Depends(site_url)) -> None:
    token = state.accounts.log_in(req.name, req.password)
    if token is None:
        # the same words whatever was wrong, so nobody learns which names exist
        raise HTTPException(401, "That name and password don’t match. After "
                                 f"{MAX_TRIES} tries, wait {WAIT.seconds // 60} minutes.")
    # other sites can't send it along with a change (lax), and no script can read it
    response.set_cookie(LOGIN_COOKIE, token, max_age=int(LOGIN_LASTS.total_seconds()),
                        httponly=True, samesite="lax", secure=site.startswith("https"))


@router.post("/logout", status_code=204)
def log_out(request: Request, response: Response, state: AppState = Depends(get_state)) -> None:
    if token := request.cookies.get(LOGIN_COOKIE):
        state.accounts.log_out(token)
    response.delete_cookie(LOGIN_COOKIE)
