"""job polling. ?kind= lets a reload or another tab find work in flight"""

from __future__ import annotations

from fastapi import APIRouter, Depends

from ...jobs import JobQueue
from ..deps import found, get_jobs
from ..schemas import JobOut

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


@router.get("")
def active_jobs(kind: str, jobs: JobQueue = Depends(get_jobs)) -> list[JobOut]:
    return [JobOut.of(j) for j in jobs.active(kind)]


@router.get("/{job_id}")
def job(job_id: str, jobs: JobQueue = Depends(get_jobs)) -> JobOut:
    return JobOut.of(found(jobs.get(job_id), f"job {job_id}"))
