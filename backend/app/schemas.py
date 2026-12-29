from datetime import datetime
from typing import Annotated, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    HttpUrl,
    field_validator,
    model_validator,
)

from app.models import ApplicationStatus, JobStatus, JobType, Role


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=120)
    role: Role

    @field_validator("email")
    @classmethod
    def normalise_email(cls, v: str) -> str:
        return v.strip().lower()

    @field_validator("full_name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("full_name must not be blank")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalise_email(cls, v: str) -> str:
        return v.strip().lower()


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    role: Role
    created_at: datetime


class HealthResponse(BaseModel):
    status: str
    database: str


# ---------- Companies ----------

MAX_SALARY_INR = 100_000_000  # 10 crore per year: a sanity cap that also catches typos


class CompanyCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    website: HttpUrl | None = None
    location: str | None = Field(default=None, max_length=120)
    description: str | None = Field(default=None, max_length=2000)

    @field_validator("name", "location", "description")
    @classmethod
    def strip_text(cls, v: str | None) -> str | None:
        return v.strip() if isinstance(v, str) else v


class CompanyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    website: str | None
    location: str | None
    description: str | None


class CompanyBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    location: str | None


# ---------- Jobs ----------


def _clean_skills(skills: list[str]) -> list[str]:
    seen: set[str] = set()
    cleaned = []
    for skill in skills:
        s = " ".join(skill.split())
        if s and s.lower() not in seen:
            seen.add(s.lower())
            cleaned.append(s)
    return cleaned


class JobFields(BaseModel):
    """Fields shared by create and update; all optional here, required ones set in JobCreate."""

    title: str | None = Field(default=None, min_length=3, max_length=160)
    description: str | None = Field(default=None, min_length=20, max_length=10_000)
    location: str | None = Field(default=None, min_length=2, max_length=120)
    job_type: JobType | None = None
    min_salary: int | None = Field(default=None, ge=0, le=MAX_SALARY_INR)
    max_salary: int | None = Field(default=None, ge=0, le=MAX_SALARY_INR)
    skills: list[Annotated[str, Field(max_length=60)]] | None = Field(default=None, max_length=15)

    @field_validator("title", "description", "location")
    @classmethod
    def strip_text(cls, v: str | None) -> str | None:
        return v.strip() if isinstance(v, str) else v

    @field_validator("skills")
    @classmethod
    def clean_skills(cls, v: list[str] | None) -> list[str] | None:
        return _clean_skills(v) if v is not None else None

    @model_validator(mode="after")
    def check_salary_range(self) -> Self:
        if (
            self.min_salary is not None
            and self.max_salary is not None
            and self.max_salary < self.min_salary
        ):
            raise ValueError("max_salary must be greater than or equal to min_salary")
        return self


class JobCreate(JobFields):
    company_id: int
    title: str = Field(min_length=3, max_length=160)
    description: str = Field(min_length=20, max_length=10_000)
    location: str = Field(min_length=2, max_length=120)
    job_type: JobType
    min_salary: int = Field(ge=0, le=MAX_SALARY_INR)
    max_salary: int = Field(ge=0, le=MAX_SALARY_INR)
    skills: list[Annotated[str, Field(max_length=60)]] = Field(default_factory=list, max_length=15)


class JobUpdate(JobFields):
    """Partial update: send only the fields that change. Status changes go through /close."""

    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="after")
    def not_empty(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("Send at least one field to update")
        for name in self.model_fields_set:
            if getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        return self


class JobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    location: str
    job_type: JobType
    min_salary: int
    max_salary: int
    skills: list[str]
    status: JobStatus
    created_at: datetime
    company: CompanyBrief


class RecruiterJobOut(JobOut):
    applicant_count: int = 0


class JobPage(BaseModel):
    items: list[JobOut]
    total: int
    page: int
    page_size: int
    pages: int


# ---------- Applications ----------


class PersonBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: EmailStr


class StatusChangeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    from_status: ApplicationStatus | None
    to_status: ApplicationStatus
    changed_at: datetime


class StatusChangeWithActor(StatusChangeOut):
    changed_by: PersonBrief | None = None


class ApplicationJobBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    location: str
    status: JobStatus
    company: CompanyBrief


class MyApplicationOut(BaseModel):
    """What a candidate sees about their own application."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    status: ApplicationStatus
    created_at: datetime
    updated_at: datetime
    job: ApplicationJobBrief
    history: list[StatusChangeOut]


class ApplicantOut(BaseModel):
    """What a recruiter sees about an application to one of their jobs."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    job_id: int
    status: ApplicationStatus
    created_at: datetime
    updated_at: datetime
    candidate: PersonBrief
    history: list[StatusChangeWithActor]
    allowed_next_statuses: list[ApplicationStatus] = []
    resume_url: str = ""


class StatusChangeRequest(BaseModel):
    status: ApplicationStatus


class PublicCompanyOut(CompanyOut):
    open_jobs: int = 0


class CitySummary(BaseModel):
    location: str
    open_jobs: int
    top_salary: int


class NotificationJob(BaseModel):
    id: int
    title: str
    company_name: str


class NotificationOut(BaseModel):
    id: int
    kind: str
    status: ApplicationStatus
    message: str
    application_id: int
    job: NotificationJob
    read: bool
    created_at: datetime


class UnreadCount(BaseModel):
    unread: int


class SavedJobOut(BaseModel):
    saved_at: datetime
    job: JobOut
