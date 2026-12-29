"""Things that belong to the signed-in user: notifications and saved jobs."""

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, joinedload

from app.db import get_db
from app.deps import get_current_user, require_role
from app.errors import conflict, not_found
from app.models import (
    Application,
    ApplicationStatus,
    Job,
    JobStatus,
    Notification,
    Role,
    SavedJob,
    User,
)
from app.schemas import NotificationJob, NotificationOut, SavedJobOut, UnreadCount

router = APIRouter(prefix="/me", tags=["me"])
candidate_only = require_role(Role.CANDIDATE)

NOTIFICATION_LIMIT = 50


# ---------- notifications ----------


def status_message(new_status: ApplicationStatus, company: str, title: str) -> str:
    """The sentence a candidate reads when a recruiter moves their application."""
    return {
        ApplicationStatus.APPLIED: f"Your application for {title} at {company} is back to applied.",
        ApplicationStatus.SHORTLISTED: f"{company} shortlisted you for {title}.",
        ApplicationStatus.INTERVIEW: f"{company} wants to interview you for {title}.",
        ApplicationStatus.OFFER: f"{company} made you an offer for {title}.",
        ApplicationStatus.REJECTED: f"{company} decided not to go ahead with you for {title}.",
    }[new_status]


def notify_status_change(db: Session, application: Application) -> None:
    """Adds a notification for the candidate. Called inside the status change's transaction,
    so the change and its notification are saved together or not at all."""
    db.add(
        Notification(
            user_id=application.candidate_id,
            application_id=application.id,
            status=application.status,
        )
    )


def _out(n: Notification) -> NotificationOut:
    job = n.application.job
    return NotificationOut(
        id=n.id,
        kind=n.kind,
        status=n.status,
        message=status_message(n.status, job.company.name, job.title),
        application_id=n.application_id,
        job=NotificationJob(id=job.id, title=job.title, company_name=job.company.name),
        read=n.read_at is not None,
        created_at=n.created_at,
    )


def _unread(db: Session, user: User) -> int:
    return db.scalar(
        select(func.count())
        .select_from(Notification)
        .where(Notification.user_id == user.id, Notification.read_at.is_(None))
    )


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[NotificationOut]:
    """The 50 newest, newest first."""
    rows = db.scalars(
        select(Notification)
        .options(
            joinedload(Notification.application).joinedload(Application.job).joinedload(Job.company)
        )
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(NOTIFICATION_LIMIT)
    )
    return [_out(n) for n in rows]


@router.get("/notifications/unread-count", response_model=UnreadCount)
def unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return UnreadCount(unread=_unread(db, user))


@router.post("/notifications/{notification_id}/read", response_model=UnreadCount)
def mark_read(
    notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> UnreadCount:
    notification = db.get(Notification, notification_id)
    # Someone else's notification answers 404, the same as one that doesn't exist.
    if notification is None or notification.user_id != user.id:
        raise not_found("Notification")
    if notification.read_at is None:
        notification.read_at = datetime.now(UTC)
        db.commit()
    return UnreadCount(unread=_unread(db, user))


@router.post("/notifications/read-all", response_model=UnreadCount)
def mark_all_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read_at.is_(None))
        .values(read_at=datetime.now(UTC))
    )
    db.commit()
    return UnreadCount(unread=0)


# ---------- saved jobs ----------


def _saved_query():
    return select(SavedJob).options(joinedload(SavedJob.job).joinedload(Job.company))


@router.get("/saved-jobs", response_model=list[SavedJobOut])
def list_saved_jobs(
    user: User = Depends(candidate_only), db: Session = Depends(get_db)
) -> list[SavedJobOut]:
    """Newest first. Jobs closed since they were saved stay in the list, marked closed."""
    rows = db.scalars(
        _saved_query()
        .where(SavedJob.user_id == user.id)
        .order_by(SavedJob.created_at.desc(), SavedJob.job_id.desc())
    )
    return [SavedJobOut(saved_at=s.created_at, job=s.job) for s in rows]


@router.put("/saved-jobs/{job_id}", response_model=SavedJobOut)
def save_job(
    job_id: int, user: User = Depends(candidate_only), db: Session = Depends(get_db)
) -> SavedJobOut:
    """Saving twice is fine: the second call changes nothing."""
    job = db.get(Job, job_id)
    if job is None:
        raise not_found("Job")
    already = db.get(SavedJob, (user.id, job_id))
    if already is None:
        if job.status != JobStatus.OPEN:
            raise conflict("job_closed", "This job is closed, so it can't be saved")
        # ON CONFLICT DO NOTHING: two quick clicks can't fail on the primary key.
        db.execute(insert(SavedJob).values(user_id=user.id, job_id=job_id).on_conflict_do_nothing())
        db.commit()
    saved = db.scalars(
        _saved_query().where(SavedJob.user_id == user.id, SavedJob.job_id == job_id)
    ).one()
    return SavedJobOut(saved_at=saved.created_at, job=saved.job)


@router.delete("/saved-jobs/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def unsave_job(
    job_id: int, user: User = Depends(candidate_only), db: Session = Depends(get_db)
) -> Response:
    saved = db.get(SavedJob, (user.id, job_id))
    if saved is not None:
        db.delete(saved)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
