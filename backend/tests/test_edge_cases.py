"""Rare paths: two requests racing each other, failed saves, missing files and the seed CLI."""

from fastapi.testclient import TestClient
from sqlalchemy import delete
from sqlalchemy.orm import Session

import app.routers.applications as applications_router
import app.routers.auth as auth_router
from app import seed as seed_module
from app.config import get_settings
from app.db import SessionLocal
from app.main import app
from app.models import Application, Resume, Role, User
from app.storage import read_resume
from tests.conftest import PDF_BYTES, stored_resumes


def test_double_click_on_apply_keeps_one_application_and_no_stray_file(
    client, recruiter, post_job, auth_header, apply, monkeypatch
):
    """The first request's check passes, then a second request commits first.
    The unique constraint catches it, and the first request's resume is never saved."""
    job = post_job(recruiter())
    headers = auth_header(email="cand@example.com")
    candidate_id = client.get("/me", headers=headers).json()["id"]

    async def read_then_lose_the_race(upload):
        pdf = await read_resume(upload)
        with SessionLocal() as other:  # the other click, committing in between
            other.add(Application(job_id=job["id"], candidate_id=candidate_id))
            other.commit()
        return pdf

    monkeypatch.setattr(applications_router, "read_resume", read_then_lose_the_race)
    res = apply(job["id"], headers)
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "already_applied"
    assert stored_resumes() == []


def test_failed_save_keeps_no_resume(recruiter, post_job, auth_header, monkeypatch):
    job = post_job(recruiter())
    headers = auth_header(email="cand@example.com")

    def broken_commit(self):
        raise RuntimeError("connection lost")

    monkeypatch.setattr(Session, "commit", broken_commit)
    with TestClient(app, raise_server_exceptions=False) as c:
        res = c.post(
            f"/jobs/{job['id']}/applications",
            files={"resume": ("cv.pdf", PDF_BYTES, "application/pdf")},
            headers=headers,
        )
    assert res.status_code == 500
    assert res.json()["error"]["code"] == "internal_error"
    assert "connection lost" not in res.text
    assert stored_resumes() == []


def test_two_sign_ups_with_one_email_at_once(register, monkeypatch):
    real_hash = auth_router.hash_password

    def hash_while_someone_else_signs_up(password):
        with SessionLocal() as other:
            other.add(
                User(
                    email="asha@example.com",
                    password_hash=real_hash("x" * 12),
                    full_name="Other Asha",
                    role=Role.CANDIDATE,
                )
            )
            other.commit()
        return real_hash(password)

    monkeypatch.setattr(auth_router, "hash_password", hash_while_someone_else_signs_up)
    res = register()
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "email_taken"


def test_missing_resume_file_is_a_clear_404(client, recruiter, post_job, auth_header, apply):
    rec = recruiter()
    job = post_job(rec)
    apply(job["id"], auth_header(email="cand@example.com"))
    [applicant] = client.get(
        f"/recruiter/jobs/{job['id']}/applications", headers=rec["headers"]
    ).json()
    with SessionLocal() as db:  # e.g. an application from before resumes were kept in the db
        db.execute(delete(Resume))
        db.commit()
    res = client.get(applicant["resume_url"], headers=rec["headers"])
    assert res.status_code == 404
    assert res.json()["error"]["message"] == "Resume file not found"


def test_recruiter_with_no_jobs_gets_an_empty_list(client, recruiter):
    assert client.get("/recruiter/jobs", headers=recruiter()["headers"]).json() == []


# ---------- the seed command ----------


def test_seed_needs_a_password(monkeypatch, capsys):
    monkeypatch.setattr(get_settings(), "seed_user_password", None)
    assert seed_module.main([]) == 1
    assert "SEED_USER_PASSWORD" in capsys.readouterr().err


def test_seed_runs_once_then_needs_reset(monkeypatch, capsys):
    monkeypatch.setattr(get_settings(), "seed_user_password", "demo-password-1")
    assert seed_module.main([]) == 0
    assert "Seeded: 2 recruiters" in capsys.readouterr().out
    assert seed_module.main([]) == 0
    assert "already there" in capsys.readouterr().out
    assert seed_module.main(["--reset"]) == 0
    assert "Seeded:" in capsys.readouterr().out
    with SessionLocal() as db:
        assert db.query(User).count() == 5  # reset, then seeded once, not twice
