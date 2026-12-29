"""Fill the database with demo data: 2 recruiters, 3 companies, 20 jobs, 3 candidates and
6 applications at different stages (each with a small sample resume PDF).

Usage (from backend/):
    python -m app.seed            # adds the demo data if it isn't there yet
    python -m app.seed --reset    # empties every table first, then adds it

Every demo user gets the password from SEED_USER_PASSWORD in .env.
Companies and people are fictional; all emails use the reserved example.com domain.
"""

import argparse
import sys

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import Base, SessionLocal
from app.models import (
    Application,
    ApplicationStatus,
    ApplicationStatusHistory,
    Company,
    Job,
    JobStatus,
    JobType,
    Notification,
    Role,
    SavedJob,
    User,
)
from app.security import hash_password
from app.storage import resume_path

LPA = 100_000  # 1 lakh rupees per annum

RECRUITERS = [
    ("priya.nair@example.com", "Priya Nair"),
    ("rohan.kulkarni@example.com", "Rohan Kulkarni"),
]
CANDIDATES = [
    ("sneha.joshi@example.com", "Sneha Joshi"),
    ("arjun.reddy@example.com", "Arjun Reddy"),
    ("meera.iyer@example.com", "Meera Iyer"),
]

# (owner index, name, website, location, description)
COMPANIES = [
    (
        0,
        "Nimbus Cloud Labs",
        "https://nimbuscloud.example.com",
        "Bengaluru",
        "A cloud cost and observability platform used by 300+ Indian SaaS teams.",
    ),
    (
        0,
        "Deccan Data Systems",
        "https://deccandata.example.com",
        "Hyderabad",
        "Builds data platforms and analytics for retail and logistics companies.",
    ),
    (
        1,
        "Kaveri Fintech",
        "https://kaverifintech.example.com",
        "Pune",
        "UPI-first payments and lending infrastructure for small businesses.",
    ),
]

FT, INTERN, CONTRACT, PT = (
    JobType.FULL_TIME,
    JobType.INTERNSHIP,
    JobType.CONTRACT,
    JobType.PART_TIME,
)

# (company index, title, location, type, min LPA, max LPA, skills, status, description)
JOBS = [
    (
        0,
        "Software Engineer I (Backend)",
        "Bengaluru",
        FT,
        8,
        14,
        ["Python", "FastAPI", "PostgreSQL", "Docker"],
        "open",
        "Build and own APIs for our cost-analytics product. You'll write tests, review code and "
        "ship to production every week with a mentor beside you.",
    ),
    (
        0,
        "Frontend Developer (React)",
        "Bengaluru",
        FT,
        7,
        12,
        ["React", "TypeScript", "Tailwind CSS"],
        "open",
        "Turn complex cloud-billing data into dashboards customers understand at a glance.",
    ),
    (
        0,
        "DevOps Engineer",
        "Remote",
        FT,
        10,
        18,
        ["AWS", "Kubernetes", "Terraform", "GitHub Actions"],
        "open",
        "Run our multi-region Kubernetes clusters and make deploys boring: automated, observable "
        "and easy to roll back.",
    ),
    (
        0,
        "Site Reliability Engineer",
        "Bengaluru",
        FT,
        14,
        24,
        ["Linux", "Prometheus", "Grafana", "Go"],
        "open",
        "Own SLOs, on-call tooling and incident reviews for a platform that processes billions of "
        "billing events a month.",
    ),
    (
        0,
        "Software Engineering Intern",
        "Bengaluru",
        INTERN,
        3,
        4,
        ["Python", "Git", "SQL"],
        "open",
        "A 6-month internship with a real project, code reviews and a pre-placement offer for "
        "strong performers. Stipend shown as an annualised figure.",
    ),
    (
        0,
        "Technical Writer (Developer Docs)",
        "Remote",
        CONTRACT,
        6,
        9,
        ["Markdown", "APIs", "Technical writing"],
        "closed",
        "Write guides and API references for developers integrating with our platform.",
    ),
    (
        0,
        "Full Stack Engineer",
        "Bengaluru",
        FT,
        12,
        20,
        ["Node.js", "React", "PostgreSQL", "Redis"],
        "open",
        "Ship end-to-end features across our Node.js services and React app, from schema to UI.",
    ),
    (
        1,
        "Data Engineer",
        "Hyderabad",
        FT,
        9,
        16,
        ["Python", "Spark", "Airflow", "SQL"],
        "open",
        "Build reliable batch and streaming pipelines that feed analytics for 40+ retail brands.",
    ),
    (
        1,
        "Data Analyst",
        "Hyderabad",
        FT,
        5,
        9,
        ["SQL", "Power BI", "Excel", "Python"],
        "open",
        "Answer business questions with SQL and dashboards, and present findings to client teams.",
    ),
    (
        1,
        "Machine Learning Engineer",
        "Hyderabad",
        FT,
        14,
        26,
        ["Python", "PyTorch", "MLOps", "Docker"],
        "open",
        "Train and deploy demand-forecasting models and keep them accurate in production.",
    ),
    (
        1,
        "Analytics Engineer",
        "Remote",
        FT,
        10,
        17,
        ["dbt", "Snowflake", "SQL"],
        "open",
        "Model clean, tested data sets in dbt that analysts and dashboards can trust.",
    ),
    (
        1,
        "QA Automation Engineer",
        "Hyderabad",
        FT,
        6,
        11,
        ["Playwright", "Python", "API testing"],
        "open",
        "Build our automated test suites for web apps and APIs, and run them in CI.",
    ),
    (
        1,
        "Data Science Intern",
        "Hyderabad",
        INTERN,
        2,
        4,
        ["Python", "pandas", "Statistics"],
        "closed",
        "Work with our data science team on forecasting experiments for a 3-month summer term.",
    ),
    (
        1,
        "Cloud Support Associate",
        "Hyderabad",
        FT,
        4,
        6,
        ["Linux", "Networking", "Azure"],
        "open",
        "Help customers with deployments and incidents on Azure; a strong entry point into cloud.",
    ),
    (
        2,
        "Backend Engineer (Java)",
        "Pune",
        FT,
        10,
        18,
        ["Java", "Spring Boot", "Kafka", "PostgreSQL"],
        "open",
        "Build the payment and settlement services behind millions of UPI transactions a day.",
    ),
    (
        2,
        "Android Developer",
        "Pune",
        FT,
        8,
        15,
        ["Kotlin", "Jetpack Compose", "REST APIs"],
        "open",
        "Build our merchant app used by 50,000+ small businesses across Maharashtra and beyond.",
    ),
    (
        2,
        "Security Engineer",
        "Pune",
        FT,
        15,
        28,
        ["Application security", "OWASP", "Cloud security"],
        "open",
        "Threat-model new features, run security reviews and help us stay PCI DSS compliant.",
    ),
    (
        2,
        "Associate Software Engineer",
        "Pune",
        FT,
        5,
        8,
        ["Java", "SQL", "Data structures"],
        "open",
        "A graduate role for 2025 and 2026 batches, with a structured 8-week onboarding programme.",
    ),
    (
        2,
        "Product Analyst",
        "Remote",
        FT,
        8,
        14,
        ["SQL", "Mixpanel", "A/B testing"],
        "open",
        "Find where merchants drop off in onboarding and design the experiments that fix it.",
    ),
    (
        2,
        "Part-time UI Designer",
        "Remote",
        PT,
        3,
        5,
        ["Figma", "Design systems", "Prototyping"],
        "open",
        "Help our product team with flows and components for 20 hours a week.",
    ),
]


# (candidate index, job index, path of statuses after "applied")
APPLICATIONS = [
    (0, 0, ["shortlisted", "interview"]),
    (0, 7, []),
    (1, 0, ["rejected"]),
    (1, 14, ["shortlisted"]),
    (2, 8, ["shortlisted", "interview", "offer"]),
    (2, 1, []),
]

# (candidate, job): a few bookmarks so the saved jobs page isn't empty in the demo.
SAVED_JOBS = [(0, 3), (0, 9), (1, 2)]


def _sample_pdf(name: str) -> bytes:
    """A tiny valid one-page PDF that says whose resume it is."""
    text_ops = f"BT /F1 18 Tf 72 720 Td (Sample resume: {name}) Tj ET".encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n" % len(text_ops) + text_ops + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % number + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % o for o in offsets)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (
        len(objects) + 1,
        xref,
    )
    return bytes(out)


def reset(db: Session) -> None:
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    db.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


def seed(db: Session, password: str) -> dict[str, int]:
    password_hash = hash_password(password)  # one hash shared by all demo users: fast seeding

    recruiters = [
        User(email=e, full_name=n, role=Role.RECRUITER, password_hash=password_hash)
        for e, n in RECRUITERS
    ]
    candidates = [
        User(email=e, full_name=n, role=Role.CANDIDATE, password_hash=password_hash)
        for e, n in CANDIDATES
    ]
    db.add_all(recruiters + candidates)

    companies = [
        Company(owner=recruiters[o], name=n, website=w, location=loc, description=d)
        for o, n, w, loc, d in COMPANIES
    ]
    db.add_all(companies)

    jobs = [
        Job(
            company=companies[c],
            title=title,
            location=location,
            job_type=job_type,
            min_salary=low * LPA,
            max_salary=high * LPA,
            skills=skills,
            status=JobStatus(status),
            description=description,
        )
        for c, title, location, job_type, low, high, skills, status, description in JOBS
    ]
    db.add_all(jobs)
    db.flush()

    applications: list[Application] = []
    notifications: list[Notification] = []
    for cand_i, job_i, path in APPLICATIONS:
        candidate, job = candidates[cand_i], jobs[job_i]
        stored = f"seed-{cand_i}-{job_i}.pdf"
        resume_path(stored).write_bytes(_sample_pdf(candidate.full_name))
        recruiter = job.company.owner
        application = Application(job=job, candidate=candidate, resume_path=stored)
        application.history.append(
            ApplicationStatusHistory(to_status=ApplicationStatus.APPLIED, changed_by=candidate)
        )
        previous = ApplicationStatus.APPLIED
        for i, step in enumerate(path):
            new = ApplicationStatus(step)
            application.history.append(
                ApplicationStatusHistory(from_status=previous, to_status=new, changed_by=recruiter)
            )
            # Each move notifies the candidate. Older ones are read; the latest is still new.
            notifications.append(
                Notification(
                    user_id=candidate.id,
                    application=application,
                    status=new,
                    read_at=None if i == len(path) - 1 else func.now(),
                )
            )
            previous = new
        application.status = previous
        applications.append(application)
    db.add_all(applications + notifications)
    saved = [SavedJob(user_id=candidates[c].id, job_id=jobs[j].id) for c, j in SAVED_JOBS]
    db.add_all(saved)
    db.commit()
    return {
        "recruiters": len(recruiters),
        "candidates": len(candidates),
        "companies": len(companies),
        "jobs": len(jobs),
        "applications": len(applications),
        "notifications": len(notifications),
        "saved jobs": len(saved),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--reset", action="store_true", help="empty every table first")
    args = parser.parse_args(argv)

    password = get_settings().seed_user_password
    if not password or len(password) < 8:
        print("Set SEED_USER_PASSWORD (8+ characters) in .env first.", file=sys.stderr)
        return 1

    with SessionLocal() as db:
        if args.reset:
            reset(db)
        elif db.scalar(select(User.id).where(User.email == RECRUITERS[0][0])) is not None:
            print("Demo data is already there. Run with --reset to start over.")
            return 0
        counts = seed(db, password)
    print("Seeded: " + ", ".join(f"{v} {k}" for k, v in counts.items()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
