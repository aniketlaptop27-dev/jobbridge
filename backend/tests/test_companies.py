def test_lists_companies_with_open_jobs(client, recruiter, post_job):
    rec_a = recruiter()  # Acme Labs
    rec_b = recruiter(email="rec.b@example.com", company="Kaveri Pay")
    recruiter(email="rec.c@example.com", company="No Jobs Yet")
    post_job(rec_a)
    post_job(rec_b)
    post_job(rec_b)
    closed = post_job(rec_a)
    client.post(f"/recruiter/jobs/{closed['id']}/close", headers=rec_a["headers"])

    res = client.get("/companies")
    assert res.status_code == 200
    assert [(c["name"], c["open_jobs"]) for c in res.json()] == [
        ("Kaveri Pay", 2),
        ("Acme Labs", 1),  # the closed job isn't counted
    ]  # a company with no open jobs isn't listed


def test_filter_jobs_by_company(client, recruiter, post_job):
    rec_a = recruiter()
    rec_b = recruiter(email="rec.b@example.com", company="Kaveri Pay")
    mine = post_job(rec_a)
    post_job(rec_b)
    res = client.get(f"/jobs?company_id={rec_a['company_id']}")
    assert [j["id"] for j in res.json()["items"]] == [mine["id"]]
    assert client.get("/jobs?company_id=0").status_code == 422
