"""Public list of companies, for the Companies page and the home page's "hiring now" strip."""

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Company, Job, JobStatus
from app.schemas import PublicCompanyOut

router = APIRouter(prefix="/companies", tags=["companies"])


@router.get("", response_model=list[PublicCompanyOut])
def list_companies(db: Session = Depends(get_db)) -> list[PublicCompanyOut]:
    """Companies with at least one open job, most open jobs first."""
    open_jobs = func.count(Job.id).label("open_jobs")
    rows = db.execute(
        select(Company, open_jobs)
        .join(Job, (Job.company_id == Company.id) & (Job.status == JobStatus.OPEN))
        .group_by(Company.id)
        .order_by(open_jobs.desc(), Company.name)
    )
    return [
        PublicCompanyOut.model_validate(company).model_copy(update={"open_jobs": count})
        for company, count in rows
    ]
