"""Rare paths: two requests racing each other, failed saves, missing files and the seed CLI."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

import app.routers.applications as applications_router
import app.routers.auth as auth_router
from app import seed as seed_module
from app.config import get_settings
from app.db import SessionLocal
from app.main import app
from app.models import Application, Role, User
from app.storage import resume_path, save_resume
from tests.conftest import PDF_BYTES, uploaded_files


def test_double_click_on_apply_keeps_one_application_and_no_stray_file(
    client, recruiter, post_job, auth_header, apply, monkeypatch
):
    """The first request's check passes, then a second request commits first.
    The unique constraint catches it, and the first request's stored file is removed."""
    job = post_job(recruiter())
    headers = auth_header(email="cand@example.com")
    candidate_id = client.get("/me", headers=headers).json()["id"]

    async def save_then_lose_the_race(upload):
        name = await save_resume(upload)
        with SessionLocal() as other:  # the other click, committing in between
            other.add(Application(job_id=job["id"], candidate_id=candidate_id, resume_path="x.pdf"))
            other.commit()
        return name

    monkeypatch.setattr(applications_router, "save_resume", save_then_lose_the_race)
    res = apply(job["id"], headers)
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "already_applied"
    assert uploaded_files() == []


def test_failed_save_removes_the_stored_resume(recruiter, post_job, auth_header, monkeypatch):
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
    assert uploaded_files() == []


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
    for stored in uploaded_files():
        stored.unlink()  # e.g. the uploads folder was wiped
    res = client.get(applicant["resume_url"], headers=rec["headers"])
    assert res.status_code == 404
    assert res.json()["error"]["message"] == "Resume file not found"


@pytest.mark.parametrize("name", ["../secret.pdf", "sub/dir.pdf", "resume.exe", ""])
def test_stored_names_must_be_plain_pdf_file_names(name):
    with pytest.raises(ValueError):
        resume_path(name)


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
