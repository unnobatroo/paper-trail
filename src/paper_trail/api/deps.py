"""one AppState + one job runner per process"""

from __future__ import annotations

import hmac
import logging
from collections.abc import Generator, Iterable
from contextlib import contextmanager
from datetime import date
from functools import lru_cache

from fastapi import Depends, HTTPException, Request

from ..bootstrap import AppState, build_state
from ..domain.models import SourceDocument
from ..jobs import Handler, JobQueue
from ..jobs.local import JobRunner
from ..jobs.postgres import PostgresJobRunner
from ..services.corpus_service import CONTENT_KINDS
from ..sources import pdf_page

log = logging.getLogger(__name__)


@lru_cache
def get_state() -> AppState:
    return build_state()


def has_review_key(request: Request, key: str) -> bool:
    """whether the request carries this deployment's key. never when none is set"""
    given = request.headers.get("x-review-key", "")
    return bool(key) and hmac.compare_digest(given.encode(), key.encode())


def key_refused(request: Request) -> HTTPException:
    """says which of the two is the matter: no key, or a wrong one"""
    return HTTPException(403, "This review key is wrong. Log out, then log in with the right one."
                         if request.headers.get("x-review-key")
                         else "This needs the review key. Log in first.")


def require_review_key(request: Request, state: AppState = Depends(get_state)) -> None:
    """write gate when REVIEW_KEY is set. shared secret, not real auth"""
    key = state.settings.review_key
    if key and not has_review_key(request, key):
        raise key_refused(request)


def found[T](row: T | None, what: str) -> T:
    """the row, or a 404 naming what isn't there ("unknown candidate 7")"""
    if row is None:
        raise HTTPException(404, f"unknown {what}")
    return row


def site_url(request: Request, state: AppState = Depends(get_state)) -> str:
    """where readers find the site, for links that leave it: no slash at the end"""
    return (state.settings.public_url or str(request.base_url)).rstrip("/")


def strategy_with_url(state: AppState, document_id: int) -> SourceDocument:
    """the strategy, when there is an address to read its pdf from"""
    doc = state.policy.document(document_id)
    if doc is None or not doc.url:
        raise HTTPException(404, "this strategy has no web address to read the page from")
    return doc


@contextmanager
def source_page_errors() -> Generator[None]:
    """a strategy's page that can't be read, as the http answer for it"""
    try:
        yield
    except pdf_page.PageMissing as exc:
        raise HTTPException(404, str(exc)) from exc
    except pdf_page.PdfUnavailable as exc:
        raise HTTPException(502, f"could not read the source page: {exc}") from exc


def _strategy_start(state: AppState) -> date | None:
    """the first day of the strategy's year: nothing older is worth reading into the corpus"""
    year = state.evidence_svc.baseline_year
    return date(year, 1, 1) if year else None


def job_handlers() -> dict[str, Handler]:
    """kind -> handler. state resolves per call so a cleared cache can't go stale"""

    def ingest(payload: dict, progress) -> dict:
        state = get_state()
        pdf = state.docs.read(payload["name"])
        if pdf is None:
            raise LookupError(f"{payload['name']} is not in the document store")
        warnings: list[str] = []
        doc_id, n = state.ingestion.ingest(
            pdf,
            payload["title"],
            payload["publisher"],
            payload.get("url", ""),
            on_progress=progress,
            warnings=warnings,
        )
        if n == 0:
            # zero candidates looks like a bug, so say why
            warnings.append("no commitments were extracted. is an llm configured (LLM_*) and "
                            "serving, and did its quotes match the pdf text?")
        return {"document_id": doc_id, "candidates": n, "warnings": warnings}

    def find_evidence(payload: dict, progress) -> dict:
        state = get_state()
        com = state.policy.commitment(payload["commitment_id"])
        if com is None:
            raise LookupError(f"unknown commitment {payload['commitment_id']}")
        warnings: list[str] = []
        links = state.evidence_svc.find_evidence(com, progress, warnings=warnings)
        return {"links": len(links), "warnings": warnings}

    def list_corpus(payload: dict, progress) -> dict:
        """every url an official site's sitemaps (or OParl papers) list, into the corpus queue.
        nothing older than the strategy is read, so an OParl listing doesn't ask for it"""
        state = get_state()
        return {"listed": state.corpus.list_source(
            payload["host"], progress, _strategy_start(state))}

    def build_corpus(payload: dict, progress) -> dict:
        """read and index the next batch of a site's listed documents; batches stay small so
        evidence searches never wait long behind them"""
        state = get_state()
        # the profile names the record collections worth reading (council decisions,
        # contracts, …); any site's posts, pages and documents are read too
        kinds = [*CONTENT_KINDS, *state.profile.record_types]
        return state.corpus.build(payload["host"], int(payload.get("limit", 50)),
                                  _strategy_start(state), kinds, progress)

    def save_copy(payload: dict, progress) -> dict:
        state = get_state()
        if not state.settings.save_copies:
            return {"copy": None}
        copy = state.copier.save(payload["evidence_id"], progress)
        return {"copy": copy and copy.model_dump(mode="json")}

    return {
        "ingest": ingest,
        "find_evidence": find_evidence,
        "list_corpus": list_corpus,
        "build_corpus": build_corpus,
        "save_copy": save_copy,
    }


@lru_cache
def get_jobs() -> JobQueue:
    """the postgres queue + worker when JOB_MODE=external (prod), in-process otherwise"""
    settings = get_state().settings
    if settings.job_mode == "external":
        return PostgresJobRunner(settings.database_url)
    return JobRunner(job_handlers())


def queue_copies(state: AppState, link_ids: Iterable[int]) -> None:
    """ask the worker to keep a copy of these confirmed sources. the decision is already saved,
    so a failure here is only logged: `maintenance save-copies` picks up what was missed"""
    if not state.settings.save_copies:
        return
    try:
        for link_id in link_ids:
            if link := state.evidence.link(link_id):
                get_jobs().submit("save_copy", {"evidence_id": link.evidence_id})
    except Exception:
        log.exception("couldn't queue saving copies of confirmed sources")
