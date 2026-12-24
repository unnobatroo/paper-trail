"""documents + starting an ingest (slow with an llm, so it's a job)"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Path, Response

from ...bootstrap import AppState
from ...domain.enums import ReviewStatus
from ...domain.models import SourceDocument, saved_id
from ...jobs import JobQueue
from ...sources import pdf_page
from ..deps import (
    get_jobs,
    get_state,
    require_review_key,
    source_page_errors,
    strategy_with_url,
)
from ..schemas import HighlightBox, IngestRequest, JobOut, QuoteMark, StrategyMap

router = APIRouter(prefix="/api/documents", tags=["documents"])

_DAY = 86400


def _picture(image: bytes, state: AppState) -> Response:
    """a picture of the strategy. the same file always gives the same one, so browsers keep it
    for a day, and a cdn, where it may keep answers at all (API_CACHE_SECONDS), for a month"""
    cdn = f", s-maxage={30 * _DAY}" if state.settings.api_cache_seconds else ""
    return Response(image, media_type="image/webp",
                    headers={"Cache-Control": f"public, max-age={_DAY}{cdn}"})


@router.get("")
def documents(state: AppState = Depends(get_state)) -> list[SourceDocument]:
    return state.policy.documents()


@router.get("/{document_id}/pages/{page}/image", response_class=Response)
def page_image(document_id: int, page: int = Path(ge=1),
               state: AppState = Depends(get_state)) -> Response:
    """one page of the strategy's own pdf, drawn as a small image"""
    doc = strategy_with_url(state, document_id)
    with source_page_errors():
        image = pdf_page.page_image(doc.url, page)
    return _picture(image, state)


@router.get("/{document_id}/map")
def strategy_map(document_id: int, response: Response,
                 state: AppState = Depends(get_state)) -> StrategyMap:
    """the whole strategy at a glance: its pages in one image, and where on them every
    confirmed quote sits"""
    doc = strategy_with_url(state, document_id)
    mentions = [c for c in state.policy.candidates(ReviewStatus.ACCEPTED)
                if c.document_id == document_id]
    with source_page_errors():
        sheet = pdf_page.sheet(doc.url)
        found = pdf_page.highlights(
            doc.url, tuple((c.source_page, c.source_excerpt) for c in mentions))
    if fresh := state.settings.api_cache_seconds:
        # a new server reads the whole pdf for this, so a cdn hands out the last map meanwhile
        response.headers["Cache-Control"] = (
            f"public, s-maxage={fresh}, stale-while-revalidate={7 * _DAY}")
    return StrategyMap(
        image_url=f"/api/documents/{doc.id}/map/image",
        pages=sheet.pages,
        columns=sheet.columns,
        page_width=sheet.page_width,
        page_height=sheet.page_height,
        # four decimals place a mark to a tenth of a point, in half the bytes
        marks=[QuoteMark(candidate_id=saved_id(c.id), page=c.source_page, boxes=[
            HighlightBox(x=round(b.x, 4), y=round(b.y, 4), w=round(b.w, 4), h=round(b.h, 4))
            for b in boxes]) for c, boxes in zip(mentions, found, strict=True)],
    )


@router.get("/{document_id}/map/image", response_class=Response)
def strategy_map_image(document_id: int, state: AppState = Depends(get_state)) -> Response:
    """every page of the strategy, small, in one image"""
    doc = strategy_with_url(state, document_id)
    with source_page_errors():
        image = pdf_page.sheet_image(doc.url)
    return _picture(image, state)


@router.get("/available")
def available(state: AppState = Depends(get_state)) -> list[str]:
    """files you can ingest"""
    return state.docs.list()


@router.post("/ingest", status_code=202,
             dependencies=[Depends(require_review_key)])
def ingest(req: IngestRequest,
           state: AppState = Depends(get_state),
           jobs: JobQueue = Depends(get_jobs)) -> JobOut:
    # fail fast on a missing file, the job re-reads it by name so the payload stays plain
    if state.docs.read(req.name) is None:
        raise HTTPException(
            404, f"{req.name} is not in the document store")

    return JobOut.of(jobs.submit("ingest", req.model_dump()))
