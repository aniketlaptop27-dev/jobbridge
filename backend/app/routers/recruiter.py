"""Recruiter-only endpoints. A recruiter can only see or change data of companies they own.

Anything that belongs to another recruiter answers 404 (not 403), so nobody can probe
which job or application ids exist.
"""

import re

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.db import get_db
from app.deps import require_role
from app.errors import AppError, conflict, not_found
from app.models import (
    Application,
    ApplicationStatus,
    ApplicationStatusHistory,
    Company,
    Job,
    JobStatus,
    Resume,
    Role,
    User,
)
from app.routers.me import notify_status_change
from app.schemas import (
    ApplicantOut,
    CompanyCreate,
    CompanyOut,
    JobCreate,
    JobUpdate,
    RecruiterJobOut,
    StatusChangeRequest,
)
from app.workflow import allowed_next, can_move

router = APIRouter(prefix="/recruiter", tags=["recruiter"])
recruiter_only = require_role(Role.RECRUITER)


# ---------- helpers ----------


def owned_job(db: Session, job_id: int, recruiter: User) -> Job:
    job = db.scalar(
        select(Job)
        .join(Job.company)
        .options(joinedload(Job.company))
        .where(Job.id == job_id, Company.owner_id == recruiter.id)
    )
    if job is None:
        raise not_found("Job")
    return job


def _applicant_counts(db: Session, job_ids: list[int]) -> dict[int, int]:
    if not job_ids:
        return {}
    rows = db.execute(
        select(Application.job_id, func.count())
        .where(Application.job_id.in_(job_ids))
        .group_by(Application.job_id)
    )
    return {job_id: count for job_id, count in rows}


def _job_out(job: Job, applicant_count: int) -> RecruiterJobOut:
    out = RecruiterJobOut.model_validate(job)
    out.applicant_count = applicant_count
    return out


# ---------- companies ----------


@router.get("/companies", response_model=list[CompanyOut])
def list_my_companies(
    user: User = Depends(recruiter_only), db: Session = Depends(get_db)
) -> list[Company]:
    return list(db.scalars(select(Company).where(Company.owner_id == user.id).order_by(Company.id)))


@router.post("/companies", response_model=CompanyOut, status_code=status.HTTP_201_CREATED)
def create_company(
    body: CompanyCreate, user: User = Depends(recruiter_only), db: Session = Depends(get_db)
) -> Company:
    company = Company(
        owner_id=user.id,
        name=body.name,
        website=str(body.website) if body.website else None,
        location=body.location,
        description=body.description,
    )
    db.add(company)
    db.commit()
    db.refresh(company)
    return company


# ---------- jobs ----------


@router.get("/jobs", response_model=list[RecruiterJobOut])
def list_my_jobs(
    job_status: JobStatus | None = Query(default=None, alias="status"),
    user: User = Depends(recruiter_only),
    db: Session = Depends(get_db),
) -> list[RecruiterJobOut]:
    query = (
        select(Job)
        .join(Job.company)
        .options(joinedload(Job.company))
        .where(Company.owner_id == user.id)
        .order_by(Job.created_at.desc(), Job.id.desc())
    )
    if job_status is not None:
        query = query.where(Job.status == job_status)
    jobs = list(db.scalars(query))
    counts = _applicant_counts(db, [j.id for j in jobs])
    return [_job_out(j, counts.get(j.id, 0)) for j in jobs]


@router.post("/jobs", response_model=RecruiterJobOut, status_code=status.HTTP_201_CREATED)
def create_job(
    body: JobCreate, user: User = Depends(recruiter_only), db: Session = Depends(get_db)
) -> RecruiterJobOut:
    company = db.get(Company, body.company_id)
    if company is None or company.owner_id != user.id:
        raise not_found("Company")
    job = Job(company=company, **body.model_dump(exclude={"company_id"}))
    db.add(job)
    db.commit()
    db.refresh(job)
    return _job_out(job, 0)


@router.get("/jobs/{job_id}", response_model=RecruiterJobOut)
def get_my_job(
    job_id: int, user: User = Depends(recruiter_only), db: Session = Depends(get_db)
) -> RecruiterJobOut:
    job = owned_job(db, job_id, user)
    return _job_out(job, _applicant_counts(db, [job.id]).get(job.id, 0))


@router.patch("/jobs/{job_id}", response_model=RecruiterJobOut)
def update_job(
    job_id: int,
    body: JobUpdate,
    user: User = Depends(recruiter_only),
    db: Session = Depends(get_db),
) -> RecruiterJobOut:
    job = owned_job(db, job_id, user)
    changes = body.model_dump(exclude_unset=True)
    # The range must still be valid after merging with the values already saved.
    new_min = changes.get("min_salary", job.min_salary)
    new_max = changes.get("max_salary", job.max_salary)
    if new_max < new_min:
        raise AppError(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "validation_error",
            "max_salary must be greater than or equal to min_salary",
        )
    for field, value in changes.items():
        setattr(job, field, value)
    db.commit()
    db.refresh(job)
    return _job_out(job, _applicant_counts(db, [job.id]).get(job.id, 0))


@router.post("/jobs/{job_id}/close", response_model=RecruiterJobOut)
def close_job(
    job_id: int, user: User = Depends(recruiter_only), db: Session = Depends(get_db)
) -> RecruiterJobOut:
    """Stops new applications. Closing a job that is already closed is fine (no error)."""
    job = owned_job(db, job_id, user)
    job.status = JobStatus.CLOSED
    db.commit()
    db.refresh(job)
    return _job_out(job, _applicant_counts(db, [job.id]).get(job.id, 0))


# ---------- applicants ----------


def _applications_query():
    return select(Application).options(
        joinedload(Application.candidate),
        selectinload(Application.history).joinedload(ApplicationStatusHistory.changed_by),
    )


def owned_application(db: Session, application_id: int, recruiter: User) -> Application:
    application = db.scalar(
        _applications_query()
        .join(Application.job)
        .join(Job.company)
        .where(Application.id == application_id, Company.owner_id == recruiter.id)
    )
    if application is None:
        raise not_found("Application")
    return application


def _applicant_out(application: Application) -> ApplicantOut:
    out = ApplicantOut.model_validate(application)
    out.allowed_next_statuses = [ApplicationStatus(s) for s in allowed_next(application.status)]
    out.resume_url = f"/recruiter/applications/{application.id}/resume"
    return out


@router.get("/jobs/{job_id}/applications", response_model=list[ApplicantOut])
def list_applicants(
    job_id: int,
    application_status: ApplicationStatus | None = Query(default=None, alias="status"),
    user: User = Depends(recruiter_only),
    db: Session = Depends(get_db),
) -> list[ApplicantOut]:
    owned_job(db, job_id, user)  # 404 unless this recruiter owns the job
    query = (
        _applications_query()
        .where(Application.job_id == job_id)
        .order_by(Application.created_at.desc(), Application.id.desc())
    )
    if application_status is not None:
        query = query.where(Application.status == application_status)
    return [_applicant_out(a) for a in db.scalars(query)]


@router.get("/applications/{application_id}", response_model=ApplicantOut)
def get_applicant(
    application_id: int, user: User = Depends(recruiter_only), db: Session = Depends(get_db)
) -> ApplicantOut:
    return _applicant_out(owned_application(db, application_id, user))


@router.get(
    "/applications/{application_id}/resume",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "description": "The resume PDF"}},
)
def download_resume(
    application_id: int, user: User = Depends(recruiter_only), db: Session = Depends(get_db)
) -> Response:
    application = owned_application(db, application_id, user)
    content = db.scalar(select(Resume.content).where(Resume.application_id == application.id))
    if content is None:
        raise not_found("Resume file")
    safe_name = re.sub(r"[^A-Za-z0-9]+", "-", application.candidate.full_name).strip("-")
    return Response(
        content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name or "candidate"}-resume.pdf"'
        },
    )


@router.patch("/applications/{application_id}/status", response_model=ApplicantOut)
def change_status(
    application_id: int,
    body: StatusChangeRequest,
    user: User = Depends(recruiter_only),
    db: Session = Depends(get_db),
) -> ApplicantOut:
    application = owned_application(db, application_id, user)
    current = application.status
    if not can_move(current, body.status):
        options = ", ".join(allowed_next(current)) or "none, this status is final"
        raise conflict(
            "invalid_status_transition",
            f"Can't move an application from {current.value} to {body.status.value}. "
            f"Allowed next: {options}",
        )
    application.status = body.status
    application.history.append(
        ApplicationStatusHistory(from_status=current, to_status=body.status, changed_by_id=user.id)
    )
    notify_status_change(db, application)
    db.commit()
    db.expire_all()
    return _applicant_out(owned_application(db, application_id, user))
