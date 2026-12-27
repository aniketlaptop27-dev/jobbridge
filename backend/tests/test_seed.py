from sqlalchemy import func, select

from app.db import SessionLocal
from app.models import Job, JobStatus
from app.seed import seed


def test_seed_creates_demo_data_that_can_log_in(login):
    with SessionLocal() as db:
        counts = seed(db, password="demo-password-1")
        locations = set(db.scalars(select(Job.location)))
        closed = db.scalar(select(func.count()).where(Job.status == JobStatus.CLOSED))
        bad_ranges = db.scalar(select(func.count()).where(Job.max_salary < Job.min_salary))

    assert counts == {"recruiters": 2, "candidates": 3, "companies": 3, "jobs": 20}
    assert {"Bengaluru", "Pune", "Hyderabad", "Remote"} <= locations
    assert closed == 2
    assert bad_ranges == 0

    res = login(email="priya.nair@example.com", password="demo-password-1")
    assert res.status_code == 200
