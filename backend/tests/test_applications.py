from app.config import get_settings
from app.db import SessionLocal
from app.models import ApplicationStatusHistory
from tests.conftest import PDF_BYTES, uploaded_files


def test_candidate_applies_with_pdf(client, recruiter, post_job, auth_header, apply):
    job = post_job(recruiter())
    candidate = auth_header(email="cand@example.com")
    res = apply(job["id"], candidate, filename="My CV (final).pdf")
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["status"] == "applied"
    assert body["job"]["title"] == job["title"]
    assert body["job"]["company"]["name"] == "Acme Labs"
    assert [h["to_status"] for h in body["history"]] == ["applied"]
    assert "resume_path" not in body  # storage details stay private

    files = uploaded_files()
    assert len(files) == 1
    assert files[0].read_bytes() == PDF_BYTES
    assert "CV" not in files[0].name and len(files[0].stem) == 32  # random hex, not user's name


def test_first_history_entry_records_who_and_when(client, recruiter, post_job, auth_header, apply):
    job = post_job(recruiter())
    apply(job["id"], auth_header(email="cand@example.com"))
    with SessionLocal() as db:
        entry = db.query(ApplicationStatusHistory).one()
        assert entry.from_status is None
        assert entry.to_status.value == "applied"
        assert entry.changed_by.email == "cand@example.com"
        assert entry.changed_at is not None


def test_cannot_apply_twice(client, recruiter, post_job, auth_header, apply):
    job = post_job(recruiter())
    candidate = auth_header(email="cand@example.com")
    assert apply(job["id"], candidate).status_code == 201
    res = apply(job["id"], candidate)
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "already_applied"
    assert len(uploaded_files()) == 1  # the second file was never stored


def test_closed_job_cannot_be_applied_to(client, recruiter, post_job, auth_header, apply):
    rec = recruiter()
    job = post_job(rec)
    client.post(f"/recruiter/jobs/{job['id']}/close", headers=rec["headers"])
    res = apply(job["id"], auth_header(email="cand@example.com"))
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "job_closed"
    assert uploaded_files() == []


def test_unknown_job(client, auth_header, apply):
    res = apply(999, auth_header(email="cand@example.com"))
    assert res.status_code == 404


def test_recruiter_cannot_apply(client, recruiter, post_job, apply):
    rec = recruiter()
    res = apply(post_job(rec)["id"], rec["headers"])
    assert res.status_code == 403


def test_anonymous_cannot_apply(client, recruiter, post_job, apply):
    res = apply(post_job(recruiter())["id"], headers={})
    assert res.status_code == 401


def test_rejects_non_pdf_content_type(client, recruiter, post_job, auth_header, apply):
    job = post_job(recruiter())
    res = apply(
        job["id"],
        auth_header(email="cand@example.com"),
        content=b"hello",
        filename="resume.docx",
        content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
    assert res.status_code == 415
    assert res.json()["error"]["code"] == "unsupported_file_type"


def test_rejects_fake_pdf(client, recruiter, post_job, auth_header, apply):
    """Named .pdf and sent as application/pdf, but the bytes are a PNG image."""
    job = post_job(recruiter())
    res = apply(
        job["id"],
        auth_header(email="cand@example.com"),
        content=b"\x89PNG\r\n\x1a\n" + b"0" * 100,
    )
    assert res.status_code == 415
    assert uploaded_files() == []


def test_rejects_empty_file(client, recruiter, post_job, auth_header, apply):
    res = apply(post_job(recruiter())["id"], auth_header(email="cand@example.com"), content=b"")
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "empty_file"


def test_size_limit(client, recruiter, post_job, auth_header, apply):
    limit = get_settings().max_resume_bytes
    job = post_job(recruiter())
    candidate = auth_header(email="cand@example.com")

    end = b"\n%%EOF\n"
    too_big = apply(job["id"], candidate, content=b"%PDF-" + b"0" * (limit - 4 - len(end)) + end)
    assert too_big.status_code == 413
    assert too_big.json()["error"]["code"] == "file_too_large"
    assert uploaded_files() == []  # partial file cleaned up

    exactly = b"%PDF-" + b"0" * (limit - 5 - len(end)) + end
    assert len(exactly) == limit
    exactly_limit = apply(job["id"], candidate, content=exactly)
    assert exactly_limit.status_code == 201


def test_missing_file(client, recruiter, post_job, auth_header):
    job = post_job(recruiter())
    res = client.post(
        f"/jobs/{job['id']}/applications", headers=auth_header(email="cand@example.com")
    )
    assert res.status_code == 422
    assert res.json()["error"]["details"][0]["field"] == "resume"


def test_candidate_lists_only_own_applications(client, recruiter, post_job, auth_header, apply):
    rec = recruiter()
    job_1 = post_job(rec, title="First job")
    job_2 = post_job(rec, title="Second job")
    me = auth_header(email="me@example.com")
    someone_else = auth_header(email="other@example.com")
    apply(job_1["id"], me)
    apply(job_2["id"], me)
    apply(job_1["id"], someone_else)

    res = client.get("/me/applications", headers=me)
    assert res.status_code == 200
    assert [a["job"]["title"] for a in res.json()] == ["Second job", "First job"]
    assert all(a["status"] == "applied" for a in res.json())


def test_candidate_sees_status_change(client, recruiter, post_job, auth_header, apply):
    rec = recruiter()
    job = post_job(rec)
    me = auth_header(email="me@example.com")
    app_id = apply(job["id"], me).json()["id"]
    client.patch(
        f"/recruiter/applications/{app_id}/status",
        json={"status": "shortlisted"},
        headers=rec["headers"],
    )
    mine = client.get("/me/applications", headers=me).json()[0]
    assert mine["status"] == "shortlisted"
    assert [h["to_status"] for h in mine["history"]] == ["applied", "shortlisted"]


def test_recruiter_cannot_use_candidate_list(client, recruiter):
    assert client.get("/me/applications", headers=recruiter()["headers"]).status_code == 403
