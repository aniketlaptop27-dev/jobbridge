"""Day 4 security checks: rate limits, CORS, error bodies, token expiry, headers and uploads."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings, get_settings
from app.errors import register_error_handlers
from app.ratelimit import RateLimiter
from app.storage import _CHUNK
from tests.conftest import PDF_BYTES, stored_resumes

# ---------- the rate limiter itself ----------


class FakeClock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def test_limiter_allows_up_to_the_limit_then_says_how_long_to_wait():
    clock = FakeClock()
    limiter = RateLimiter(3, 60, clock=clock)
    assert [limiter.hit("a") for _ in range(3)] == [None, None, None]
    clock.now += 10
    assert limiter.hit("a") == pytest.approx(50)  # the first attempt expires 60 s after it
    assert limiter.hit("b") is None  # other keys are counted separately


def test_limiter_window_slides():
    clock = FakeClock()
    limiter = RateLimiter(2, 60, clock=clock)
    limiter.hit("a")
    clock.now += 30
    limiter.hit("a")
    clock.now += 31  # the first attempt is now older than the window
    assert limiter.hit("a") is None
    assert limiter.hit("a") is not None


def test_limiter_forgets_idle_keys():
    clock = FakeClock()
    limiter = RateLimiter(1, 60, clock=clock)
    for i in range(10_001):
        limiter.hit(f"k{i}")
    clock.now += 61
    limiter.hit("fresh")
    assert len(limiter._hits) < 10


# ---------- limits on sign-in and sign-up ----------


def test_login_is_limited_per_account(client, register, login):
    register()
    limit = get_settings().login_rate_limit
    for _ in range(limit):
        assert login(password="wrong-password").status_code == 401
    res = login()  # even the right password waits now
    assert res.status_code == 429
    assert res.json()["error"]["code"] == "too_many_attempts"
    assert 1 <= int(res.headers["retry-after"]) <= 60
    # Another account from the same address isn't blocked by this one's limit.
    register(email="other@example.com")
    assert login(email="other@example.com").status_code == 200


def test_login_is_limited_per_address_across_accounts(client, login):
    per_ip = get_settings().login_rate_limit * 3
    for i in range(per_ip):
        assert login(email=f"guess{i}@example.com").status_code == 401
    assert login(email="one-more@example.com").status_code == 429


def test_login_email_case_does_not_dodge_the_limit(client, login):
    for _ in range(get_settings().login_rate_limit):
        login(email="asha@example.com")
    assert login(email="ASHA@example.com").status_code == 429


def test_register_is_limited_per_address(client, register):
    limit = get_settings().register_rate_limit
    for i in range(limit):
        assert register(email=f"user{i}@example.com").status_code == 201
    res = register(email="late@example.com")
    assert res.status_code == 429
    assert "minutes" in res.json()["error"]["message"]


# ---------- CORS ----------


def _preflight(client, origin):
    return client.options(
        "/auth/login",
        headers={"Origin": origin, "Access-Control-Request-Method": "POST"},
    )


def test_cors_allows_the_configured_origin(client):
    origin = get_settings().cors_origin_list[0]
    res = _preflight(client, origin)
    assert res.status_code == 200
    assert res.headers["access-control-allow-origin"] == origin
    assert "access-control-allow-credentials" not in res.headers


def test_cors_refuses_other_origins(client):
    res = _preflight(client, "https://evil.example.com")
    assert res.status_code == 400
    assert "access-control-allow-origin" not in res.headers
    res = client.get("/health", headers={"Origin": "https://evil.example.com"})
    assert "access-control-allow-origin" not in res.headers


@pytest.mark.parametrize(
    "bad", ["*", "http://localhost:5173/", "https://app.example.com/path", "localhost:5173"]
)
def test_settings_refuse_loose_origins(bad):
    with pytest.raises(ValidationError):
        Settings(jwt_secret="x" * 40, cors_origins=bad)


def test_settings_accept_a_list_of_exact_origins():
    s = Settings(jwt_secret="x" * 40, cors_origins="http://localhost:5173, https://jobs.example.in")
    assert s.cors_origin_list == ["http://localhost:5173", "https://jobs.example.in"]


# ---------- errors, headers and tokens ----------


def test_crash_returns_a_plain_message_without_internals():
    crash_app = FastAPI()
    register_error_handlers(crash_app)

    @crash_app.get("/boom")
    def boom():
        raise RuntimeError("database password is hunter2")

    res = TestClient(crash_app, raise_server_exceptions=False).get("/boom")
    assert res.status_code == 500
    assert res.json()["error"]["code"] == "internal_error"
    assert "hunter2" not in res.text
    assert "Traceback" not in res.text and "RuntimeError" not in res.text


def test_security_headers_on_every_response(client):
    for res in (client.get("/health"), client.get("/nope")):
        assert res.headers["x-content-type-options"] == "nosniff"
        assert res.headers["x-frame-options"] == "DENY"
        assert res.headers["referrer-policy"] == "no-referrer"


def test_expired_token_has_its_own_code(client, register):
    register()
    settings = get_settings()
    expired = jwt.encode(
        {"sub": "1", "role": "candidate", "exp": datetime.now(UTC) - timedelta(seconds=1)},
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )
    res = client.get("/me", headers={"Authorization": f"Bearer {expired}"})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "token_expired"
    garbage = client.get("/me", headers={"Authorization": "Bearer not-a-token"})
    assert garbage.json()["error"]["code"] == "not_authenticated"


def test_token_signed_with_none_algorithm_is_refused(client, register):
    register()
    unsigned = jwt.encode(
        {"sub": "1", "exp": datetime.now(UTC) + timedelta(minutes=5)}, key=None, algorithm="none"
    )
    assert client.get("/me", headers={"Authorization": f"Bearer {unsigned}"}).status_code == 401


# ---------- uploads are judged by their bytes ----------


@pytest.fixture
def job_and_candidate(recruiter, post_job, auth_header):
    return post_job(recruiter())["id"], auth_header(email="cand@example.com")


PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 100


def test_png_renamed_to_pdf_is_refused(apply, job_and_candidate):
    job_id, headers = job_and_candidate
    res = apply(job_id, headers, content=PNG, filename="resume.pdf", content_type="application/pdf")
    assert res.status_code == 415
    assert stored_resumes() == []


def test_pdf_without_an_end_is_refused(apply, job_and_candidate):
    job_id, headers = job_and_candidate
    res = apply(job_id, headers, content=b"%PDF-1.4\n1 0 obj << >> endobj\n")
    assert res.status_code == 415
    assert stored_resumes() == []


@pytest.mark.parametrize("marker", [b"/JavaScript", b"/JS", b"/Launch", b"/EmbeddedFile"])
def test_pdf_with_active_content_is_refused(apply, job_and_candidate, marker):
    job_id, headers = job_and_candidate
    content = b"%PDF-1.7\n1 0 obj << /OpenAction << /S " + marker + b" >> >> endobj\n%%EOF\n"
    res = apply(job_id, headers, content=content)
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "unsafe_file"
    assert stored_resumes() == []


def test_marker_split_across_two_chunks_is_still_found(apply, job_and_candidate):
    job_id, headers = job_and_candidate
    # The server reads 5 bytes, then chunks. Put "/JavaScript" across the first chunk's end.
    start = 5 + _CHUNK - 4
    content = b"%PDF-" + b"0" * (start - 5) + b"/JavaScript" + b"\n%%EOF\n"
    assert apply(job_id, headers, content=content).status_code == 422


def test_names_that_only_start_like_a_marker_are_fine(apply, job_and_candidate):
    job_id, headers = job_and_candidate
    content = PDF_BYTES.replace(b"/Catalog", b"/Catalog /JSFont /Launcher")
    assert apply(job_id, headers, content=content).status_code == 201


@pytest.mark.parametrize(
    "given",
    [
        "postgres://u:p@ep-cool-1.neon.tech/jobbridge?sslmode=require",
        "postgresql://u:p@ep-cool-1.neon.tech/jobbridge?sslmode=require",
        "postgresql+psycopg://u:p@ep-cool-1.neon.tech/jobbridge?sslmode=require",
    ],
)
def test_host_database_urls_are_accepted_as_pasted(given):
    s = Settings(jwt_secret="x" * 40, database_url=given)
    assert (
        s.database_url == "postgresql+psycopg://u:p@ep-cool-1.neon.tech/jobbridge?sslmode=require"
    )
