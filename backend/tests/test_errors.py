"""Every error the API returns has the shape {"error": {"code", "message"}}."""


def _assert_error(res, status: int, code: str):
    assert res.status_code == status
    body = res.json()
    assert set(body) == {"error"}
    assert body["error"]["code"] == code
    assert isinstance(body["error"]["message"], str) and body["error"]["message"]


def test_unknown_route(client):
    _assert_error(client.get("/no-such-page"), 404, "not_found")


def test_wrong_method(client):
    _assert_error(client.delete("/health"), 405, "method_not_allowed")


def test_validation_error_lists_fields(client):
    res = client.post("/auth/register", json={"email": "bad"})
    _assert_error(res, 422, "validation_error")
    fields = {d["field"] for d in res.json()["error"]["details"]}
    assert {"email", "password", "full_name", "role"} <= fields


def test_missing_token(client):
    res = client.get("/me")
    _assert_error(res, 401, "not_authenticated")
    assert res.headers["www-authenticate"] == "Bearer"


def test_root_redirects_to_docs(client):
    res = client.get("/", follow_redirects=False)
    assert res.status_code == 307
    assert res.headers["location"] == "/docs"
