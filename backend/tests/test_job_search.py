import pytest


@pytest.fixture
def jobs(client, recruiter, post_job):
    """Five jobs from two companies; one of them closed."""
    rec_a = recruiter()
    rec_b = recruiter(email="rec.b@example.com", company="Kaveri Pay")
    created = {
        "backend": post_job(
            rec_a,
            title="Backend Engineer",
            location="Pune",
            skills=["Python", "Django"],
            min_salary=800_000,
            max_salary=1_400_000,
        ),
        "frontend": post_job(
            rec_a,
            title="Frontend Developer",
            location="Bengaluru",
            skills=["React", "TypeScript"],
            description="Build dashboards in React for finance teams across India.",
            min_salary=600_000,
            max_salary=1_000_000,
        ),
        "intern": post_job(
            rec_b,
            title="Data Intern",
            location="Remote",
            job_type="internship",
            skills=["SQL", "Excel"],
            description="Clean data and build reports; pandas experience is a plus.",
            min_salary=200_000,
            max_salary=300_000,
        ),
        "sre": post_job(
            rec_b,
            title="Site Reliability Engineer",
            location="remote",
            skills=["Kubernetes", "Go"],
            description="Keep our payment systems up; you'll write Python tooling too.",
            min_salary=1_800_000,
            max_salary=2_800_000,
        ),
        "closed": post_job(rec_b, title="Old Python Role", location="Pune"),
    }
    client.post(f"/recruiter/jobs/{created['closed']['id']}/close", headers=rec_b["headers"])
    return created


def _ids(res):
    assert res.status_code == 200, res.text
    return [j["id"] for j in res.json()["items"]]


def test_lists_only_open_jobs_newest_first(client, jobs):
    res = client.get("/jobs")
    body = res.json()
    assert body["total"] == 4
    assert _ids(res) == [jobs[k]["id"] for k in ("sre", "intern", "frontend", "backend")]
    assert body["items"][0]["company"]["name"] == "Kaveri Pay"


def test_keyword_matches_title_description_and_skills(client, jobs):
    # "python" is a skill of backend, in the description of sre, and the title of the closed job
    assert set(_ids(client.get("/jobs?q=python"))) == {jobs["backend"]["id"], jobs["sre"]["id"]}
    assert _ids(client.get("/jobs?q=dashboards")) == [jobs["frontend"]["id"]]
    assert _ids(client.get("/jobs?q=typescript")) == [jobs["frontend"]["id"]]


def test_keyword_uses_stemming_and_web_search_syntax(client, jobs):
    # "engineers" matches "Engineer"; "-reliability" excludes the SRE job
    ids = _ids(client.get("/jobs?q=engineers -reliability"))
    assert ids == [jobs["backend"]["id"]]


def test_location_filter_is_case_insensitive(client, jobs):
    ids = _ids(client.get("/jobs?location=REMOTE"))
    assert set(ids) == {jobs["intern"]["id"], jobs["sre"]["id"]}


def test_job_type_filter(client, jobs):
    assert _ids(client.get("/jobs?job_type=internship")) == [jobs["intern"]["id"]]


def test_min_salary_keeps_jobs_that_can_pay_it(client, jobs):
    ids = _ids(client.get("/jobs?min_salary=1200000"))
    assert set(ids) == {jobs["backend"]["id"], jobs["sre"]["id"]}


def test_filters_combine(client, jobs):
    ids = _ids(client.get("/jobs?q=python&location=pune&min_salary=1000000"))
    assert ids == [jobs["backend"]["id"]]


def test_sort_by_salary(client, jobs):
    ids = _ids(client.get("/jobs?sort=salary"))
    assert ids == [jobs[k]["id"] for k in ("sre", "backend", "frontend", "intern")]


def test_pagination(client, jobs):
    first = client.get("/jobs?page=1&page_size=3").json()
    second = client.get("/jobs?page=2&page_size=3").json()
    assert (first["total"], first["pages"], len(first["items"])) == (4, 2, 3)
    assert len(second["items"]) == 1
    assert {j["id"] for j in first["items"]}.isdisjoint({j["id"] for j in second["items"]})
    beyond = client.get("/jobs?page=9&page_size=3").json()
    assert beyond["items"] == [] and beyond["total"] == 4


def test_no_results(client, jobs):
    body = client.get("/jobs?q=cobol").json()
    assert body == {"items": [], "total": 0, "page": 1, "page_size": 20, "pages": 0}


@pytest.mark.parametrize(
    "query",
    ["sort=cheapest", "page=0", "page_size=51", "min_salary=-1", "job_type=volunteer"],
)
def test_invalid_query_parameters(client, query):
    res = client.get(f"/jobs?{query}")
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "validation_error"


def test_job_detail(client, jobs):
    res = client.get(f"/jobs/{jobs['backend']['id']}")
    assert res.status_code == 200
    assert res.json()["title"] == "Backend Engineer"
    assert "applicant_count" not in res.json()  # recruiter-only field


def test_closed_job_detail_still_loads(client, jobs):
    res = client.get(f"/jobs/{jobs['closed']['id']}")
    assert res.status_code == 200
    assert res.json()["status"] == "closed"


def test_unknown_job_detail(client):
    res = client.get("/jobs/999")
    assert res.status_code == 404
    assert res.json()["error"] == {"code": "not_found", "message": "Job not found"}


def test_locations_lists_open_job_locations_once(client, jobs):
    # "Remote" and "remote" count as one location (2 jobs); the closed job isn't counted
    assert client.get("/jobs/locations").json() == ["Remote", "Bengaluru", "Pune"]


def test_cities_count_open_jobs_and_best_pay(client, jobs):
    # Remote: intern (3L) + sre (28L); the closed Pune job doesn't count toward Pune
    assert client.get("/jobs/cities").json() == [
        {"location": "Remote", "open_jobs": 2, "top_salary": 2_800_000},
        {"location": "Bengaluru", "open_jobs": 1, "top_salary": 1_000_000},
        {"location": "Pune", "open_jobs": 1, "top_salary": 1_400_000},
    ]


def test_locations_empty_without_jobs(client):
    assert client.get("/jobs/locations").json() == []
