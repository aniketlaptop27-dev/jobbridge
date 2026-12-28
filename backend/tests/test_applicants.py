import pytest

from tests.conftest import PDF_BYTES


@pytest.fixture
def setup(client, recruiter, post_job, auth_header, apply):
    """Recruiter A with a job and one applicant; recruiter B with their own company."""
    rec_a = recruiter()
    rec_b = recruiter(email="rec.b@example.com", company="Other Co")
    job = post_job(rec_a)
    candidate = auth_header(email="sneha@example.com")
    application = apply(job["id"], candidate).json()
    return {
        "rec_a": rec_a["headers"],
        "rec_b": rec_b["headers"],
        "candidate": candidate,
        "job_id": job["id"],
        "app_id": application["id"],
    }


def _move(client, s, status, headers=None):
    return client.patch(
        f"/recruiter/applications/{s['app_id']}/status",
        json={"status": status},
        headers=headers or s["rec_a"],
    )


def test_list_applicants_for_own_job(client, setup):
    res = client.get(f"/recruiter/jobs/{setup['job_id']}/applications", headers=setup["rec_a"])
    assert res.status_code == 200
    [applicant] = res.json()
    assert applicant["candidate"]["email"] == "sneha@example.com"
    assert applicant["status"] == "applied"
    assert applicant["allowed_next_statuses"] == ["shortlisted", "rejected"]
    assert applicant["resume_url"] == f"/recruiter/applications/{setup['app_id']}/resume"
    assert applicant["history"][0]["changed_by"]["email"] == "sneha@example.com"


def test_applicant_count_on_my_jobs(client, setup):
    jobs = client.get("/recruiter/jobs", headers=setup["rec_a"]).json()
    assert jobs[0]["applicant_count"] == 1


def test_filter_applicants_by_status(client, setup):
    url = f"/recruiter/jobs/{setup['job_id']}/applications"
    _move(client, setup, "shortlisted")
    assert len(client.get(f"{url}?status=shortlisted", headers=setup["rec_a"]).json()) == 1
    assert client.get(f"{url}?status=applied", headers=setup["rec_a"]).json() == []


def test_recruiter_b_cannot_see_recruiter_a_applicants(client, setup):
    res = client.get(f"/recruiter/jobs/{setup['job_id']}/applications", headers=setup["rec_b"])
    assert res.status_code == 404
    res = client.get(f"/recruiter/applications/{setup['app_id']}", headers=setup["rec_b"])
    assert res.status_code == 404


def test_candidate_cannot_see_applicants(client, setup):
    res = client.get(f"/recruiter/jobs/{setup['job_id']}/applications", headers=setup["candidate"])
    assert res.status_code == 403


def test_download_resume(client, setup):
    res = client.get(f"/recruiter/applications/{setup['app_id']}/resume", headers=setup["rec_a"])
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert 'filename="Asha-Patil-resume.pdf"' in res.headers["content-disposition"]
    assert res.content == PDF_BYTES


def test_resume_download_is_private(client, setup):
    url = f"/recruiter/applications/{setup['app_id']}/resume"
    assert client.get(url, headers=setup["rec_b"]).status_code == 404
    assert client.get(url, headers=setup["candidate"]).status_code == 403
    assert client.get(url).status_code == 401


def test_status_moves_forward_and_records_history(client, setup):
    for status in ("shortlisted", "interview", "offer"):
        res = _move(client, setup, status)
        assert res.status_code == 200, res.text
        assert res.json()["status"] == status

    history = res.json()["history"]
    assert [(h["from_status"], h["to_status"]) for h in history] == [
        (None, "applied"),
        ("applied", "shortlisted"),
        ("shortlisted", "interview"),
        ("interview", "offer"),
    ]
    assert all(h["changed_by"]["email"] == "rec.a@example.com" for h in history[1:])
    times = [h["changed_at"] for h in history]
    assert times == sorted(times)
    assert res.json()["allowed_next_statuses"] == []


def test_reject_from_any_open_stage(client, setup):
    _move(client, setup, "shortlisted")
    res = _move(client, setup, "rejected")
    assert res.status_code == 200
    assert res.json()["status"] == "rejected"


@pytest.mark.parametrize(
    ("path", "illegal"),
    [
        (["shortlisted", "interview", "offer"], "applied"),  # offer back to applied
        ([], "offer"),  # skipping stages
        ([], "applied"),  # same status
        (["rejected"], "shortlisted"),  # rejected is final
        (["shortlisted"], "applied"),  # backwards
    ],
)
def test_illegal_moves_are_refused(client, setup, path, illegal):
    for status in path:
        assert _move(client, setup, status).status_code == 200
    res = _move(client, setup, illegal)
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "invalid_status_transition"
    history = client.get(f"/recruiter/applications/{setup['app_id']}", headers=setup["rec_a"])
    assert len(history.json()["history"]) == len(path) + 1  # nothing extra written


def test_recruiter_b_cannot_change_status(client, setup):
    res = _move(client, setup, "shortlisted", headers=setup["rec_b"])
    assert res.status_code == 404
    mine = client.get("/me/applications", headers=setup["candidate"]).json()[0]
    assert mine["status"] == "applied"


def test_candidate_cannot_change_status(client, setup):
    assert _move(client, setup, "offer", headers=setup["candidate"]).status_code == 403


def test_invalid_status_value(client, setup):
    res = _move(client, setup, "hired")
    assert res.status_code == 422


def test_browser_can_read_resume_file_name(client, setup):
    res = client.get(
        f"/recruiter/applications/{setup['app_id']}/resume",
        headers={**setup["rec_a"], "Origin": "http://localhost:5173"},
    )
    assert res.headers["access-control-expose-headers"] == "Content-Disposition"
