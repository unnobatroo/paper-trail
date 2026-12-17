"""one AppState + one job runner per process"""

from __future__ import annotations

import hmac
from datetime import date
from functools import lru_cache

from fastapi import Depends, HTTPException, Request

from ..bootstrap import AppState, build_state
from ..jobs.local import JobRunner
from ..services.corpus_service import CONTENT_KINDS


@lru_cache
def get_state() -> AppState:
    return build_state()


def require_review_key(request: Request, state: AppState = Depends(get_state)) -> None:
    """write gate when REVIEW_KEY is set. shared secret, not real auth"""
    key = state.settings.review_key
    given = request.headers.get("x-review-key", "")
    if key and not hmac.compare_digest(given.encode(), key.encode()):
        raise HTTPException(403, "this deployment requires a review key for changes")


def _handlers():
    """kind -> handler. state resolves per call so a cleared cache can't go stale"""

    def ingest(payload: dict, progress) -> dict:
        state = get_state()
        pdf = state.docs.read(payload["name"])
        if pdf is None:
            raise LookupError(f"{payload['name']} is not in the document store")
        doc_id, n = state.ingestion.ingest(
            pdf,
            payload["title"],
            payload["publisher"],
            payload.get("url", ""),
            on_progress=progress,
        )
        result: dict = {"document_id": doc_id, "candidates": n}
        if n == 0:
            # zero candidates looks like a bug, so say why
            result["warnings"] = [
                "no commitments were extracted. is an llm configured (LLM_*) and serving, "
                "and did its quotes match the pdf text?",
            ]
        return result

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
        year = state.evidence_svc.baseline_year
        return {"listed": state.corpus.list_source(
            payload["host"], progress, date(year, 1, 1) if year else None)}

    def build_corpus(payload: dict, progress) -> dict:
        """read and index the next batch of a site's listed documents; batches stay small so
        evidence searches never wait long behind them"""
        state = get_state()
        year = state.evidence_svc.baseline_year
        since = date(year, 1, 1) if year else None
        # the profile names the record collections worth reading (council decisions,
        # contracts, …); any site's posts, pages and documents are read too
        kinds = [*CONTENT_KINDS, *state.profile.record_types]
        return state.corpus.build(payload["host"], int(payload.get("limit", 50)), since, kinds,
                                  progress)

    return {
        "ingest": ingest,
        "find_evidence": find_evidence,
        "list_corpus": list_corpus,
        "build_corpus": build_corpus,
    }


@lru_cache
def get_jobs():
    """the postgres queue + worker when JOB_MODE=external (prod), in-process otherwise"""
    settings = get_state().settings
    if settings.job_mode == "external":
        from ..jobs.postgres import PostgresJobRunner

        return PostgresJobRunner(settings.database_url)
    return JobRunner(_handlers())
