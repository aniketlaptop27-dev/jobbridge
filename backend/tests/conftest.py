"""Test setup: a separate PostgreSQL database, migrated with Alembic, emptied after every test.

The test database URL comes from TEST_DATABASE_URL (environment or the repo's .env).
It must be set before the app is imported, because the engine is created at import time.
"""

import os
import shutil
import tempfile
from pathlib import Path

from dotenv import dotenv_values

_env_file = dotenv_values(Path(__file__).resolve().parents[2] / ".env")
_test_url = os.environ.get("TEST_DATABASE_URL") or _env_file.get("TEST_DATABASE_URL")
if not _test_url:
    raise RuntimeError("Set TEST_DATABASE_URL (see .env.example) before running the tests")
if _test_url == (os.environ.get("DATABASE_URL") or _env_file.get("DATABASE_URL")):
    raise RuntimeError("TEST_DATABASE_URL must point to a different database than DATABASE_URL")
os.environ["DATABASE_URL"] = _test_url
# Resumes uploaded by tests go to a throwaway folder, never backend/uploads.
_UPLOAD_DIR = Path(tempfile.mkdtemp(prefix="jobbridge-test-uploads-"))
os.environ["UPLOAD_DIR"] = str(_UPLOAD_DIR)
os.environ.setdefault("JWT_SECRET", "test-secret-that-is-long-enough-for-hs256-0000")

import pytest  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from alembic import command  # noqa: E402
from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.routers.auth import LIMITERS  # noqa: E402

BACKEND_DIR = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="session", autouse=True)
def migrated_database():
    """Start from an empty schema and run the real migrations, so they are tested too."""
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public"))
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", _test_url)
    command.upgrade(cfg, "head")
    yield
    engine.dispose()
    shutil.rmtree(_UPLOAD_DIR, ignore_errors=True)


@pytest.fixture(autouse=True)
def clean_tables():
    yield
    for limiter in LIMITERS:
        limiter.reset()
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    for stored in _UPLOAD_DIR.iterdir():
        stored.unlink()


def uploaded_files() -> list[Path]:
    return sorted(_UPLOAD_DIR.iterdir())


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def register(client):
    def _register(email="asha@example.com", password="s3cret-pass", role="candidate", name=None):
        return client.post(
            "/auth/register",
            json={
                "email": email,
                "password": password,
                "full_name": name or "Asha Patil",
                "role": role,
            },
        )

    return _register


@pytest.fixture
def login(client):
    def _login(email="asha@example.com", password="s3cret-pass"):
        return client.post("/auth/login", json={"email": email, "password": password})

    return _login


@pytest.fixture
def auth_header(register, login):
    def _auth_header(email="asha@example.com", role="candidate"):
        register(email=email, role=role)
        token = login(email=email).json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    return _auth_header


JOB_PAYLOAD = {
    "title": "Backend Engineer",
    "description": "Build and run the Python APIs behind our hiring platform.",
    "location": "Pune",
    "job_type": "full_time",
    "min_salary": 800_000,
    "max_salary": 1_400_000,
    "skills": ["Python", "FastAPI", "PostgreSQL"],
}


@pytest.fixture
def recruiter(client, auth_header):
    """Creates a recruiter with one company. Returns {"headers", "company_id"}."""

    def _recruiter(email="rec.a@example.com", company="Acme Labs"):
        headers = auth_header(email=email, role="recruiter")
        res = client.post("/recruiter/companies", json={"name": company}, headers=headers)
        assert res.status_code == 201, res.text
        return {"headers": headers, "company_id": res.json()["id"]}

    return _recruiter


@pytest.fixture
def post_job(client):
    def _post_job(rec, **overrides):
        payload = {**JOB_PAYLOAD, "company_id": rec["company_id"], **overrides}
        res = client.post("/recruiter/jobs", json=payload, headers=rec["headers"])
        assert res.status_code == 201, res.text
        return res.json()

    return _post_job


PDF_BYTES = b"%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n"


@pytest.fixture
def apply(client):
    def _apply(job_id, headers, content=PDF_BYTES, filename="resume.pdf", content_type=None):
        files = {"resume": (filename, content, content_type or "application/pdf")}
        return client.post(f"/jobs/{job_id}/applications", files=files, headers=headers)

    return _apply
