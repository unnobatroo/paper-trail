"""what readers send about a promise. anyone can send, only a reviewer can read"""

from __future__ import annotations

import hmac
from collections.abc import Generator
from contextlib import contextmanager

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from ...bootstrap import AppState
from ...domain.models import ReaderMessage, saved_id
from ...repositories.evidence import AlreadyThere, MessageGone
from ...repositories.mapping import published
from ...repositories.reader_messages import ChallengeUsed, InboxFull
from ...services.reader_links import NotOnPage
from ...services.reader_messages import ChallengeFailed
from ...sources.public_link import LinkUnreadable
from ..deps import found, get_state, queue_copies
from ..schemas import (
    AddReaderLinkRequest,
    LinkedAlready,
    ReaderLinkAdded,
    ReaderLinkView,
    ReaderMessageRequest,
    ReaderMessageView,
)


def no_store(response: Response) -> None:
    """nothing here may stay in the cdn, which caches what the api answers"""
    response.headers["Cache-Control"] = "no-store"


router = APIRouter(prefix="/api/reader-messages", tags=["reader messages"],
                   dependencies=[Depends(no_store)])


def require_open(state: AppState = Depends(get_state)) -> None:
    if not state.reader_messages.open:
        raise HTTPException(404, "this deployment takes no messages from readers")


def require_reviewer(request: Request, state: AppState = Depends(get_state)) -> None:
    """unlike the rest of the api this is never open, also when no review key is set"""
    key = state.settings.review_key
    given = request.headers.get("x-review-key", "")
    if not key or not hmac.compare_digest(given.encode(), key.encode()):
        raise HTTPException(403, "readers' messages need the review key")


@router.get("/challenge", dependencies=[Depends(require_open)])
def challenge(state: AppState = Depends(get_state)) -> dict:
    """the puzzle a browser solves before it sends a message. each one works once"""
    return state.reader_messages.challenge()


@router.post("", status_code=201, dependencies=[Depends(require_open)])
def send(req: ReaderMessageRequest, state: AppState = Depends(get_state)) -> dict:
    message = ReaderMessage(kind=req.kind, url=req.url, note=req.note)
    try:
        found(state.reader_messages.send(req.promise_id, message, req.altcha) or None,
              f"promise {req.promise_id}")
    except (ChallengeFailed, ChallengeUsed) as exc:
        raise HTTPException(400, "the spam check failed or is too old") from exc
    except InboxFull as exc:
        raise HTTPException(409, "too many messages are waiting to be read") from exc
    return {"ok": True}


@router.get("", dependencies=[Depends(require_reviewer)])
def waiting(state: AppState = Depends(get_state)) -> list[ReaderMessageView]:
    """the newest first"""
    return [ReaderMessageView(**message.model_dump(exclude={"commitment_id"}),
                              promise_id=promise_id, promise_title=title)
            for message, promise_id, title in state.reader_messages.waiting()]


@router.delete("/{message_id}", dependencies=[Depends(require_reviewer)])
def delete(message_id: int, state: AppState = Depends(get_state)) -> dict:
    """one that is dealt with"""
    found(state.reader_messages.delete(message_id) or None, f"message {message_id}")
    return {"ok": True}


@contextmanager
def _link_errors(message_id: int) -> Generator[None]:
    """why a reader's link can't be read or added, as the http answer for it"""
    try:
        yield
    except MessageGone as exc:
        raise HTTPException(404, f"unknown message {message_id}") from exc
    except LinkUnreadable as exc:
        raise HTTPException(422, str(exc)) from exc
    except NotOnPage as exc:
        raise HTTPException(422, "The page doesn't say this word for word. Read the link again "
                                 "and pick a passage.") from exc
    except AlreadyThere as exc:
        raise HTTPException(409, "This page is already a source or a suggestion for this "
                                 "promise. Decide on it there.") from exc


@router.post("/{message_id}/read", dependencies=[Depends(require_reviewer)])
def read_link(message_id: int, state: AppState = Depends(get_state)) -> ReaderLinkView:
    """the page behind the link of a message, downloaded now. nothing is saved"""
    with _link_errors(message_id):
        got = state.reader_links.read(message_id)
    link = got.already
    return ReaderLinkView(
        url=got.page.url, title=got.title, published_on=got.page.published_on,
        publisher=got.publisher, official=got.official, passages=got.passages,
        passage_count=got.passage_count,
        already=LinkedAlready(link_id=saved_id(link.id),
                              review_status=link.review_status,
                              is_source=published(link.model_dump()) is not None) if link else None)


@router.post("/{message_id}/add", status_code=201, dependencies=[Depends(require_reviewer)])
def add_link(message_id: int, req: AddReaderLinkRequest,
             state: AppState = Depends(get_state)) -> ReaderLinkAdded:
    """the page becomes a confirmed source of the promise, and the message is dealt with"""
    with _link_errors(message_id):
        link_id = state.reader_links.add(message_id, req.passage, req.relationship)
    queue_copies(state, [link_id])
    return ReaderLinkAdded(link_id=link_id)
