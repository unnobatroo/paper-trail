"""commitments + kicking off evidence search (minutes long, so it's a job)"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ...bootstrap import AppState
from ...domain.models import Commitment
from ...jobs import JobQueue
from ...services.review_service import UnknownJurisdiction
from ..deps import found, get_jobs, get_state, require_review_key
from ..schemas import JobOut, JurisdictionRequest

router = APIRouter(prefix="/api/commitments", tags=["commitments"])


@router.get("")
def commitments(state: AppState = Depends(get_state)) -> list[Commitment]:
    return state.policy.commitments()


@router.post("/{commitment_id}/find-evidence", status_code=202,
             dependencies=[Depends(require_review_key)])
def find_evidence(commitment_id: int,
                  state: AppState = Depends(get_state),
                  jobs: JobQueue = Depends(get_jobs)) -> JobOut:
    found(state.policy.commitment(commitment_id), f"commitment {commitment_id}")
    return JobOut.of(jobs.submit("find_evidence", {"commitment_id": commitment_id}))


@router.post("/{commitment_id}/jurisdiction", dependencies=[Depends(require_review_key)])
def set_jurisdiction(commitment_id: int, req: JurisdictionRequest,
                     state: AppState = Depends(get_state)) -> Commitment:
    """reviewer picks the asset owner, next search follows it"""
    try:
        state.review.set_jurisdiction(commitment_id, req.jurisdiction)
    except UnknownJurisdiction as exc:
        # the shape the endpoint declares for a 422 (HTTPValidationError)
        raise HTTPException(422, [{"loc": ["body", "jurisdiction"], "msg": str(exc),
                                   "type": "value_error"}]) from exc
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc
    return found(state.policy.commitment(commitment_id), f"commitment {commitment_id}")
