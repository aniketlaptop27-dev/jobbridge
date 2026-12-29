from sqlalchemy import func, select

from app.db import SessionLocal
from app.models import ApplicationStatus, Job, JobStatus
from app.seed import seed
from app.workflow import can_move


def test_seed_creates_demo_data_that_can_log_in(login):
    with SessionLocal() as db:
        counts = seed(db, password="demo-password-1")
        locations = set(db.scalars(select(Job.location)))
        closed = db.scalar(select(func.count()).where(Job.status == JobStatus.CLOSED))
        bad_ranges = db.scalar(select(func.count()).where(Job.max_salary < Job.min_salary))

    assert counts == {
        "recruiters": 2,
        "candidates": 3,
        "companies": 3,
        "jobs": 20,
        "applications": 6,
        "notifications": 7,
        "saved jobs": 3,
    }
    assert {"Bengaluru", "Pune", "Hyderabad", "Remote"} <= locations
    assert closed == 2
    assert bad_ranges == 0

    res = login(email="priya.nair@example.com", password="demo-password-1")
    assert res.status_code == 200


def test_seeded_applications_follow_the_rules(client, login):

    with SessionLocal() as db:
        seed(db, password="demo-password-1")
    token = login(email="priya.nair@example.com", password="demo-password-1").json()
    headers = {"Authorization": f"Bearer {token['access_token']}"}
    jobs = client.get("/recruiter/jobs", headers=headers).json()
    applicants = [
        a
        for j in jobs
        for a in client.get(f"/recruiter/jobs/{j['id']}/applications", headers=headers).json()
    ]
    assert applicants, "Priya's jobs should have seeded applicants"
    for a in applicants:
        steps = [(h["from_status"], h["to_status"]) for h in a["history"]]
        assert steps[0] == (None, "applied")
        assert all(can_move(ApplicationStatus(f), ApplicationStatus(t)) for f, t in steps[1:])
        resume = client.get(a["resume_url"], headers=headers)
        assert resume.status_code == 200 and resume.content.startswith(b"%PDF-")
