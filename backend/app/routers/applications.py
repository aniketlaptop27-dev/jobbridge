"""Candidate side of applications: apply to a job with a PDF resume, list my applications."""

from fastapi import APIRouter, Depends, File, UploadFile, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.db import get_db
from app.deps import require_role
from app.errors import conflict, not_found
from app.models import (
    Application,
    ApplicationStatus,
    ApplicationStatusHistory,
    Job,
    JobStatus,
    Role,
    User,
)
from app.schemas import MyApplicationOut
from app.storage import delete_resume, save_resume

router = APIRouter(tags=["applications"])
candidate_only = require_role(Role.CANDIDATE)


def _load_my_application(db: Session, application_id: int) -> Application:
    return db.scalars(
        select(Application)
        .options(
            joinedload(Application.job).joinedload(Job.company),
            selectinload(Application.history),
        )
        .where(Application.id == application_id)
    ).one()


@router.post(
    "/jobs/{job_id}/applications",
    response_model=MyApplicationOut,
    status_code=status.HTTP_201_CREATED,
)
async def apply_to_job(
    job_id: int,
    resume: UploadFile = File(description="Your resume as a PDF, up to 2 MB"),
    user: User = Depends(candidate_only),
    db: Session = Depends(get_db),
) -> Application:
    job = db.get(Job, job_id)
    if job is None:
        raise not_found("Job")
    if job.status != JobStatus.OPEN:
        raise conflict("job_closed", "This job is no longer accepting applications")
    already = db.scalar(
        select(Application.id).where(
            Application.job_id == job_id, Application.candidate_id == user.id
        )
    )
    if already is not None:
        raise conflict("already_applied", "You have already applied to this job")

    # Checked and stored only after the cheap checks above pass.
    stored_name = await save_resume(resume)
    application = Application(job_id=job_id, candidate_id=user.id, resume_path=stored_name)
    application.history.append(
        ApplicationStatusHistory(
            from_status=None, to_status=ApplicationStatus.APPLIED, changed_by_id=user.id
        )
    )
    db.add(application)
    try:
        db.commit()
    except IntegrityError:  # a double-click raced past the check above
        db.rollback()
        delete_resume(stored_name)
        raise conflict("already_applied", "You have already applied to this job") from None
    except Exception:
        db.rollback()
        delete_resume(stored_name)
        raise
    return _load_my_application(db, application.id)


@router.get("/me/applications", response_model=list[MyApplicationOut])
def my_applications(
    user: User = Depends(candidate_only), db: Session = Depends(get_db)
) -> list[Application]:
    return list(
        db.scalars(
            select(Application)
            .options(
                joinedload(Application.job).joinedload(Job.company),
                selectinload(Application.history),
            )
            .where(Application.candidate_id == user.id)
            .order_by(Application.created_at.desc(), Application.id.desc())
        )
    )
