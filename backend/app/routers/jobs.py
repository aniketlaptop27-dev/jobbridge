"""Public job search. Anyone can search; only open jobs are listed."""

from enum import StrEnum

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.db import get_db
from app.errors import not_found
from app.models import Job, JobStatus, JobType
from app.schemas import JobOut, JobPage

router = APIRouter(prefix="/jobs", tags=["jobs"])


class JobSort(StrEnum):
    NEWEST = "newest"
    SALARY = "salary"


@router.get("", response_model=JobPage)
def search_jobs(
    q: str | None = Query(
        default=None, max_length=100, description="Keywords: title, description or skills"
    ),
    location: str | None = Query(default=None, max_length=120, description="City or 'Remote'"),
    job_type: JobType | None = None,
    min_salary: int | None = Query(
        default=None, ge=0, description="Jobs that can pay at least this much per year (INR)"
    ),
    sort: JobSort = JobSort.NEWEST,
    page: int = Query(default=1, ge=1, le=1000),
    page_size: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
) -> JobPage:
    filters = [Job.status == JobStatus.OPEN]
    if q and q.strip():
        # websearch syntax: "react native" for phrases, -java to exclude, OR between words.
        filters.append(Job.search_vector.op("@@")(func.websearch_to_tsquery("english", q.strip())))
    if location and location.strip():
        filters.append(func.lower(Job.location) == location.strip().lower())
    if job_type is not None:
        filters.append(Job.job_type == job_type)
    if min_salary is not None:
        filters.append(Job.max_salary >= min_salary)

    total = db.scalar(select(func.count()).select_from(Job).where(*filters)) or 0

    order = (
        (Job.max_salary.desc(), Job.id.desc())
        if sort == JobSort.SALARY
        else (Job.created_at.desc(), Job.id.desc())
    )
    jobs = db.scalars(
        select(Job)
        .options(joinedload(Job.company))
        .where(*filters)
        .order_by(*order)
        .limit(page_size)
        .offset((page - 1) * page_size)
    )
    return JobPage(
        items=[JobOut.model_validate(j) for j in jobs],
        total=total,
        page=page,
        page_size=page_size,
        pages=(total + page_size - 1) // page_size,
    )


@router.get("/{job_id}", response_model=JobOut)
def get_job(job_id: int, db: Session = Depends(get_db)) -> Job:
    """Closed jobs are still returned (status shows "closed"), so old links keep working."""
    job = db.scalar(select(Job).options(joinedload(Job.company)).where(Job.id == job_id))
    if job is None:
        raise not_found("Job")
    return job
