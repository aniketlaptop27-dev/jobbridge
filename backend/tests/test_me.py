"""Notifications when a recruiter moves an application, and saved jobs."""

import pytest

from app.db import SessionLocal
from app.models import ApplicationStatus, Notification
from app.routers.me import status_message


@pytest.fixture
def applied(client, recruiter, post_job, auth_header, apply):
    """A recruiter, their job, and a candidate who applied. Returns the pieces."""
    rec = recruiter()
    job = post_job(rec, title="Data Engineer")
    candidate = auth_header(email="cand@example.com")
    application = apply(job["id"], candidate).json()
    return {"rec": rec, "job": job, "candidate": candidate, "application": application}


def _move(client, rec, application_id, status):
    res = client.patch(
        f"/recruiter/applications/{application_id}/status",
        json={"status": status},
        headers=rec["headers"],
    )
    assert res.status_code == 200, res.text
    return res


def _unread(client, headers):
    res = client.get("/me/notifications/unread-count", headers=headers)
    assert res.status_code == 200
    return res.json()["unread"]


# ---------- notifications ----------


def test_applying_alone_creates_no_notification(client, applied):
    assert _unread(client, applied["candidate"]) == 0
    assert client.get("/me/notifications", headers=applied["candidate"]).json() == []


def test_status_change_notifies_the_candidate(client, applied):
    _move(client, applied["rec"], applied["application"]["id"], "shortlisted")
    assert _unread(client, applied["candidate"]) == 1
    [n] = client.get("/me/notifications", headers=applied["candidate"]).json()
    assert n["status"] == "shortlisted"
    assert n["message"] == "Acme Labs shortlisted you for Data Engineer."
    assert n["job"] == {
        "id": applied["job"]["id"],
        "title": "Data Engineer",
        "company_name": "Acme Labs",
    }
    assert n["application_id"] == applied["application"]["id"]
    assert n["read"] is False


def test_notifications_are_newest_first(client, applied):
    for status in ("shortlisted", "interview", "offer"):
        _move(client, applied["rec"], applied["application"]["id"], status)
    statuses = [
        n["status"] for n in client.get("/me/notifications", headers=applied["candidate"]).json()
    ]
    assert statuses == ["offer", "interview", "shortlisted"]
    assert _unread(client, applied["candidate"]) == 3


def test_a_refused_move_creates_no_notification(client, applied):
    res = client.patch(
        f"/recruiter/applications/{applied['application']['id']}/status",
        json={"status": "offer"},  # can't skip straight to offer
        headers=applied["rec"]["headers"],
    )
    assert res.status_code == 409
    assert _unread(client, applied["candidate"]) == 0


def test_the_recruiter_is_not_notified_of_their_own_change(client, applied):
    _move(client, applied["rec"], applied["application"]["id"], "shortlisted")
    assert _unread(client, applied["rec"]["headers"]) == 0


def test_mark_one_read_then_all(client, applied):
    app_id = applied["application"]["id"]
    _move(client, applied["rec"], app_id, "shortlisted")
    _move(client, applied["rec"], app_id, "interview")
    newest, older = client.get("/me/notifications", headers=applied["candidate"]).json()

    res = client.post(f"/me/notifications/{older['id']}/read", headers=applied["candidate"])
    assert res.json() == {"unread": 1}
    again = client.post(f"/me/notifications/{older['id']}/read", headers=applied["candidate"])
    assert again.json() == {"unread": 1}  # reading twice changes nothing

    res = client.post("/me/notifications/read-all", headers=applied["candidate"])
    assert res.json() == {"unread": 0}
    assert all(
        n["read"] for n in client.get("/me/notifications", headers=applied["candidate"]).json()
    )


def test_cannot_read_someone_elses_notification(client, applied, auth_header):
    _move(client, applied["rec"], applied["application"]["id"], "shortlisted")
    [n] = client.get("/me/notifications", headers=applied["candidate"]).json()
    stranger = auth_header(email="stranger@example.com")
    res = client.post(f"/me/notifications/{n['id']}/read", headers=stranger)
    assert res.status_code == 404
    assert _unread(client, applied["candidate"]) == 1
    assert client.post("/me/notifications/9999/read", headers=stranger).status_code == 404


def test_notifications_need_sign_in(client):
    assert client.get("/me/notifications").status_code == 401
    assert client.get("/me/notifications/unread-count").status_code == 401


def test_list_is_capped_at_fifty(client, applied):
    candidate_id = client.get("/me", headers=applied["candidate"]).json()["id"]
    with SessionLocal() as db:
        db.add_all(
            Notification(
                user_id=candidate_id,
                application_id=applied["application"]["id"],
                status=ApplicationStatus.SHORTLISTED,
            )
            for _ in range(60)
        )
        db.commit()
    assert len(client.get("/me/notifications", headers=applied["candidate"]).json()) == 50
    assert _unread(client, applied["candidate"]) == 60


@pytest.mark.parametrize(
    ("status", "text"),
    [
        ("applied", "Your application for QA at Acme is back to applied."),
        ("shortlisted", "Acme shortlisted you for QA."),
        ("interview", "Acme wants to interview you for QA."),
        ("offer", "Acme made you an offer for QA."),
        ("rejected", "Acme decided not to go ahead with you for QA."),
    ],
)
def test_every_status_has_a_message(status, text):
    assert status_message(ApplicationStatus(status), "Acme", "QA") == text


# ---------- saved jobs ----------


def test_save_list_and_unsave(client, recruiter, post_job, auth_header):
    rec = recruiter()
    first = post_job(rec, title="First")
    second = post_job(rec, title="Second")
    me = auth_header(email="cand@example.com")

    res = client.put(f"/me/saved-jobs/{first['id']}", headers=me)
    assert res.status_code == 200
    assert res.json()["job"]["title"] == "First"
    client.put(f"/me/saved-jobs/{second['id']}", headers=me)
    titles = [s["job"]["title"] for s in client.get("/me/saved-jobs", headers=me).json()]
    assert titles == ["Second", "First"]  # newest first

    assert client.delete(f"/me/saved-jobs/{first['id']}", headers=me).status_code == 204
    assert client.delete(f"/me/saved-jobs/{first['id']}", headers=me).status_code == 204
    assert [s["job"]["id"] for s in client.get("/me/saved-jobs", headers=me).json()] == [
        second["id"]
    ]


def test_saving_twice_keeps_one_row_and_the_first_date(client, recruiter, post_job, auth_header):
    job = post_job(recruiter())
    me = auth_header(email="cand@example.com")
    first = client.put(f"/me/saved-jobs/{job['id']}", headers=me).json()
    second = client.put(f"/me/saved-jobs/{job['id']}", headers=me).json()
    assert first["saved_at"] == second["saved_at"]
    assert len(client.get("/me/saved-jobs", headers=me).json()) == 1


def test_saved_list_is_per_candidate(client, recruiter, post_job, auth_header):
    job = post_job(recruiter())
    a = auth_header(email="a@example.com")
    b = auth_header(email="b@example.com")
    client.put(f"/me/saved-jobs/{job['id']}", headers=a)
    assert client.get("/me/saved-jobs", headers=b).json() == []


def test_closed_job_cannot_be_saved_but_stays_saved(client, recruiter, post_job, auth_header):
    rec = recruiter()
    kept = post_job(rec, title="Kept")
    late = post_job(rec, title="Late")
    me = auth_header(email="cand@example.com")
    client.put(f"/me/saved-jobs/{kept['id']}", headers=me)
    for job in (kept, late):
        client.post(f"/recruiter/jobs/{job['id']}/close", headers=rec["headers"])

    res = client.put(f"/me/saved-jobs/{late['id']}", headers=me)
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "job_closed"
    [saved] = client.get("/me/saved-jobs", headers=me).json()
    assert saved["job"]["status"] == "closed"
    # Saving an already-saved job again is still fine after it closed.
    assert client.put(f"/me/saved-jobs/{kept['id']}", headers=me).status_code == 200


def test_saving_unknown_job(client, auth_header):
    res = client.put("/me/saved-jobs/9999", headers=auth_header(email="cand@example.com"))
    assert res.status_code == 404


def test_only_candidates_save_jobs(client, recruiter, post_job):
    rec = recruiter()
    job = post_job(rec)
    assert client.put(f"/me/saved-jobs/{job['id']}", headers=rec["headers"]).status_code == 403
    assert client.get("/me/saved-jobs", headers=rec["headers"]).status_code == 403
    assert client.get("/me/saved-jobs").status_code == 401
