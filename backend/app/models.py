from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    Computed,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, TSVECTOR
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Role(StrEnum):
    CANDIDATE = "candidate"
    RECRUITER = "recruiter"


class JobType(StrEnum):
    FULL_TIME = "full_time"
    PART_TIME = "part_time"
    INTERNSHIP = "internship"
    CONTRACT = "contract"


class JobStatus(StrEnum):
    OPEN = "open"
    CLOSED = "closed"


class ApplicationStatus(StrEnum):
    APPLIED = "applied"
    SHORTLISTED = "shortlisted"
    INTERVIEW = "interview"
    OFFER = "offer"
    REJECTED = "rejected"


def _enum(enum_cls: type[StrEnum], name: str) -> Enum:
    # Store the lowercase values ("candidate"), not the Python member names ("CANDIDATE").
    return Enum(enum_cls, name=name, values_callable=lambda e: [m.value for m in e])


JOB_SEARCH_VECTOR_SQL = (
    "setweight(to_tsvector('english', coalesce(title, '')), 'A') || "
    "setweight(to_tsvector('english', jobbridge_skills_text(skills)), 'A') || "
    "setweight(to_tsvector('english', coalesce(description, '')), 'B')"
)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(120))
    role: Mapped[Role] = mapped_column(_enum(Role, "user_role"))

    companies: Mapped[list["Company"]] = relationship(back_populates="owner")


class Company(TimestampMixin, Base):
    __tablename__ = "companies"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(160))
    website: Mapped[str | None] = mapped_column(String(300))
    location: Mapped[str | None] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(Text)

    owner: Mapped[User] = relationship(back_populates="companies")
    jobs: Mapped[list["Job"]] = relationship(back_populates="company")


class Job(TimestampMixin, Base):
    __tablename__ = "jobs"
    __table_args__ = (
        CheckConstraint("min_salary >= 0", name="min_salary_not_negative"),
        CheckConstraint("max_salary >= min_salary", name="salary_range_valid"),
        # Search and filter indexes, created in migration 0002 (reasons in BUILDLOG.md, Day 2).
        Index("ix_jobs_search", "search_vector", postgresql_using="gin"),
        Index(
            "ix_jobs_open_newest",
            text("created_at DESC"),
            text("id DESC"),
            postgresql_where=text("status = 'open'"),
        ),
        Index(
            "ix_jobs_open_salary",
            text("max_salary DESC"),
            text("id DESC"),
            postgresql_where=text("status = 'open'"),
        ),
        Index(
            "ix_jobs_open_type_newest",
            "job_type",
            text("created_at DESC"),
            postgresql_where=text("status = 'open'"),
        ),
        Index("ix_jobs_location_lower", func.lower(text("location"))),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text)
    location: Mapped[str] = mapped_column(String(120))
    job_type: Mapped[JobType] = mapped_column(_enum(JobType, "job_type"))
    # Annual CTC in INR, stored as whole rupees.
    min_salary: Mapped[int] = mapped_column(Integer)
    max_salary: Mapped[int] = mapped_column(Integer)
    skills: Mapped[list[str]] = mapped_column(ARRAY(String(60)), server_default="{}")
    status: Mapped[JobStatus] = mapped_column(
        _enum(JobStatus, "job_status"), server_default=JobStatus.OPEN.value, index=True
    )
    # Full-text search document, kept up to date by PostgreSQL (migration 0002).
    # Deferred: it is only used in WHERE clauses, never sent to clients.
    search_vector: Mapped[str | None] = mapped_column(
        TSVECTOR,
        Computed(JOB_SEARCH_VECTOR_SQL, persisted=True),
        deferred=True,
    )

    company: Mapped[Company] = relationship(back_populates="jobs")
    applications: Mapped[list["Application"]] = relationship(back_populates="job")


class Application(TimestampMixin, Base):
    __tablename__ = "applications"
    __table_args__ = (UniqueConstraint("job_id", "candidate_id", name="one_application_per_job"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), index=True)
    candidate_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    status: Mapped[ApplicationStatus] = mapped_column(
        _enum(ApplicationStatus, "application_status"),
        server_default=ApplicationStatus.APPLIED.value,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    job: Mapped[Job] = relationship(back_populates="applications")
    candidate: Mapped[User] = relationship()
    # Loaded only when asked for (lists of applications never pull the PDF bytes).
    resume: Mapped["Resume | None"] = relationship(
        back_populates="application", lazy="raise_on_sql", cascade="all, delete-orphan"
    )
    history: Mapped[list["ApplicationStatusHistory"]] = relationship(
        back_populates="application",
        # id breaks ties: changes made in one transaction share the same changed_at.
        order_by="(ApplicationStatusHistory.changed_at, ApplicationStatusHistory.id)",
    )


class ApplicationStatusHistory(Base):
    __tablename__ = "application_status_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    application_id: Mapped[int] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), index=True
    )
    # Null for the first entry, when the application is created.
    from_status: Mapped[ApplicationStatus | None] = mapped_column(
        _enum(ApplicationStatus, "application_status")
    )
    to_status: Mapped[ApplicationStatus] = mapped_column(
        _enum(ApplicationStatus, "application_status")
    )
    changed_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    application: Mapped[Application] = relationship(back_populates="history")
    changed_by: Mapped[User | None] = relationship()


class Notification(TimestampMixin, Base):
    """Something a user should know about. For now: a recruiter moved their application."""

    __tablename__ = "notifications"
    __table_args__ = (
        # The header asks for the unread count on every page; this keeps that cheap.
        Index("ix_notifications_unread", "user_id", postgresql_where=text("read_at IS NULL")),
        Index("ix_notifications_user_newest", "user_id", text("created_at DESC"), text("id DESC")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(40), server_default="status_changed")
    application_id: Mapped[int] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), index=True
    )
    # The status the application moved to. The message is written from this when it's read.
    status: Mapped[ApplicationStatus] = mapped_column(
        _enum(ApplicationStatus, "application_status")
    )
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    application: Mapped[Application] = relationship()


class SavedJob(Base):
    """A job a candidate bookmarked. Saving the same job twice is the same row."""

    __tablename__ = "saved_jobs"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    job_id: Mapped[int] = mapped_column(
        ForeignKey("jobs.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    job: Mapped[Job] = relationship()


class Resume(Base):
    """An application's resume PDF, kept in the database.

    In the database rather than on disk because free hosts wipe their disk on every restart,
    and because the resume and its application then save in one transaction: a failed apply
    can't leave a stray file behind.
    """

    __tablename__ = "resumes"

    id: Mapped[int] = mapped_column(primary_key=True)
    application_id: Mapped[int] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), unique=True
    )
    content: Mapped[bytes] = mapped_column(LargeBinary)
    size_bytes: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    application: Mapped[Application] = relationship(back_populates="resume")
