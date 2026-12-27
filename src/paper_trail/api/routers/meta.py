"""health checks + what this deployment runs"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ...bootstrap import AppState
from ...repositories.db import connect
from ..deps import get_state, require_review_key
from ..schemas import CouncilLetter, GlossaryTerm, MetaOut, ProfileOption

router = APIRouter()


@router.get("/healthz")
def healthz() -> dict:
    return {"ok": True}


@router.get("/readyz")
def readyz(state: AppState = Depends(get_state)) -> dict:
    try:
        with connect(state.settings.database_url) as conn:
            # a real write, rolled back: proves the role can still write, not just read
            conn.execute("SELECT 1 FROM jobs LIMIT 1")
            conn.execute("INSERT INTO readiness_probe(id,checked_at) VALUES(1,now()) "
                         "ON CONFLICT(id) DO UPDATE SET checked_at=excluded.checked_at")
            conn.rollback()
    except Exception as exc:
        raise HTTPException(503, "storage readiness check failed") from exc
    return {"ok": True}


@router.post("/api/review-key/check", status_code=204, dependencies=[Depends(require_review_key)])
def check_review_key() -> None:
    """whether this key is the right one, so a wrong one is noticed when it is saved"""


@router.get("/api/meta")
def meta(state: AppState = Depends(get_state)) -> MetaOut:
    s = state.settings
    profile = state.profile
    loaded = bool(profile.status_rules)
    return MetaOut(
        deployment=s.deployment,
        storage="postgres",
        embed_model=s.embed_model,
        reranker=s.reranker_model,
        search_provider=s.search_provider,
        llm_extraction=s.llm_configured,
        review_required=bool(s.review_key),
        reader_messages=state.reader_messages.open,
        sources_only=not state.policy.may_change_candidates(),
        language_profile_loaded=loaded,
        language_name=profile.name if loaded else "",
        language_code=profile.code if loaded else "",
        glossary=[GlossaryTerm(term=t, meaning=m) for t, m in profile.glossary.items()],
        jurisdictions=[ProfileOption(code=c, label=label)
                       for c, label, _ in profile.jurisdictions],
        topics=[ProfileOption(code=c, label=label) for c, label, _ in profile.topics],
        place=profile.place,
        council_letter=(CouncilLetter(**profile.council_letter)
                        if profile.council_letter else None),
        currency=profile.currency,
    )
