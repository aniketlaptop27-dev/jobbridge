from tests.conftest import JOB_PAYLOAD


def test_recruiter_creates_and_lists_companies(client, recruiter):
    rec = recruiter()
    res = client.post(
        "/recruiter/companies",
        json={"name": "  Second Co  ", "website": "https://second.example.com"},
        headers=rec["headers"],
    )
    assert res.status_code == 201
    names = [c["name"] for c in client.get("/recruiter/companies", headers=rec["headers"]).json()]
    assert names == ["Acme Labs", "Second Co"]


def test_candidate_cannot_create_company(client, auth_header):
    res = client.post("/recruiter/companies", json={"name": "Nope"}, headers=auth_header())
    assert res.status_code == 403


def test_create_job(client, recruiter):
    rec = recruiter()
    payload = {
        **JOB_PAYLOAD,
        "company_id": rec["company_id"],
        "skills": ["Python", " python ", "Fast  API", ""],
    }
    res = client.post("/recruiter/jobs", json=payload, headers=rec["headers"])
    assert res.status_code == 201
    job = res.json()
    assert job["status"] == "open"
    assert job["company"]["name"] == "Acme Labs"
    assert job["applicant_count"] == 0
    assert job["skills"] == ["Python", "Fast API"]  # trimmed, de-duplicated, blanks dropped


def test_candidate_cannot_post_job(client, auth_header, recruiter):
    rec = recruiter()
    res = client.post(
        "/recruiter/jobs",
        json={**JOB_PAYLOAD, "company_id": rec["company_id"]},
        headers=auth_header(email="cand@example.com"),
    )
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


def test_anonymous_cannot_post_job(client, recruiter):
    rec = recruiter()
    res = client.post("/recruiter/jobs", json={**JOB_PAYLOAD, "company_id": rec["company_id"]})
    assert res.status_code == 401


def test_cannot_post_job_for_another_recruiters_company(client, recruiter):
    rec_a = recruiter()
    rec_b = recruiter(email="rec.b@example.com", company="Other Co")
    res = client.post(
        "/recruiter/jobs",
        json={**JOB_PAYLOAD, "company_id": rec_a["company_id"]},
        headers=rec_b["headers"],
    )
    assert res.status_code == 404


def test_create_job_validation(client, recruiter):
    rec = recruiter()
    res = client.post(
        "/recruiter/jobs",
        json={
            **JOB_PAYLOAD,
            "company_id": rec["company_id"],
            "min_salary": 1_500_000,
            "max_salary": 900_000,
            "job_type": "volunteer",
            "title": "x",
        },
        headers=rec["headers"],
    )
    assert res.status_code == 422
    fields = {d["field"] for d in res.json()["error"]["details"]}
    assert {"job_type", "title"} <= fields


def test_salary_range_checked(client, recruiter):
    rec = recruiter()
    res = client.post(
        "/recruiter/jobs",
        json={**JOB_PAYLOAD, "company_id": rec["company_id"], "min_salary": 9, "max_salary": 1},
        headers=rec["headers"],
    )
    assert res.status_code == 422
    assert "max_salary" in res.json()["error"]["details"][0]["message"]


def test_list_my_jobs_only_shows_my_jobs(client, recruiter, post_job):
    rec_a = recruiter()
    rec_b = recruiter(email="rec.b@example.com", company="Other Co")
    post_job(rec_a, title="Job A1")
    post_job(rec_a, title="Job A2")
    post_job(rec_b, title="Job B1")
    titles = [j["title"] for j in client.get("/recruiter/jobs", headers=rec_a["headers"]).json()]
    assert titles == ["Job A2", "Job A1"]  # newest first


def test_list_my_jobs_filter_by_status(client, recruiter, post_job):
    rec = recruiter()
    keep = post_job(rec, title="Still open")
    closed = post_job(rec, title="Closed one")
    client.post(f"/recruiter/jobs/{closed['id']}/close", headers=rec["headers"])
    res = client.get("/recruiter/jobs?status=open", headers=rec["headers"])
    assert [j["id"] for j in res.json()] == [keep["id"]]


def test_get_my_job_and_not_others(client, recruiter, post_job):
    rec_a = recruiter()
    rec_b = recruiter(email="rec.b@example.com", company="Other Co")
    job = post_job(rec_a)
    assert client.get(f"/recruiter/jobs/{job['id']}", headers=rec_a["headers"]).status_code == 200
    assert client.get(f"/recruiter/jobs/{job['id']}", headers=rec_b["headers"]).status_code == 404


def test_edit_job(client, recruiter, post_job):
    rec = recruiter()
    job = post_job(rec)
    res = client.patch(
        f"/recruiter/jobs/{job['id']}",
        json={"title": "Senior Backend Engineer", "max_salary": 2_000_000},
        headers=rec["headers"],
    )
    assert res.status_code == 200
    assert res.json()["title"] == "Senior Backend Engineer"
    assert res.json()["max_salary"] == 2_000_000
    assert res.json()["min_salary"] == JOB_PAYLOAD["min_salary"]  # untouched


def test_edit_job_checks_range_against_saved_values(client, recruiter, post_job):
    rec = recruiter()
    job = post_job(rec)  # max is 14 LPA
    res = client.patch(
        f"/recruiter/jobs/{job['id']}", json={"min_salary": 2_000_000}, headers=rec["headers"]
    )
    assert res.status_code == 422


def test_edit_job_rejects_empty_null_and_unknown_fields(client, recruiter, post_job):
    rec = recruiter()
    job = post_job(rec)
    url = f"/recruiter/jobs/{job['id']}"
    assert client.patch(url, json={}, headers=rec["headers"]).status_code == 422
    assert client.patch(url, json={"title": None}, headers=rec["headers"]).status_code == 422
    assert client.patch(url, json={"status": "open"}, headers=rec["headers"]).status_code == 422


def test_cannot_edit_or_close_another_recruiters_job(client, recruiter, post_job):
    rec_a = recruiter()
    rec_b = recruiter(email="rec.b@example.com", company="Other Co")
    job = post_job(rec_a)
    res = client.patch(
        f"/recruiter/jobs/{job['id']}", json={"title": "Hijacked"}, headers=rec_b["headers"]
    )
    assert res.status_code == 404
    res = client.post(f"/recruiter/jobs/{job['id']}/close", headers=rec_b["headers"])
    assert res.status_code == 404
    unchanged = client.get(f"/recruiter/jobs/{job['id']}", headers=rec_a["headers"]).json()
    assert unchanged["title"] == JOB_PAYLOAD["title"] and unchanged["status"] == "open"


def test_close_job_is_idempotent(client, recruiter, post_job):
    rec = recruiter()
    job = post_job(rec)
    for _ in range(2):
        res = client.post(f"/recruiter/jobs/{job['id']}/close", headers=rec["headers"])
        assert res.status_code == 200
        assert res.json()["status"] == "closed"
