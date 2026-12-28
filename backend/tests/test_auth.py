from datetime import UTC, datetime, timedelta

import jwt
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.config import get_settings
from app.db import SessionLocal
from app.deps import require_role
from app.errors import register_error_handlers
from app.models import Role, User
from app.security import create_access_token


def test_register_creates_user_and_hides_password(register):
    res = register(email="  Asha@Example.COM ")
    assert res.status_code == 201
    body = res.json()
    assert body["email"] == "asha@example.com"  # trimmed and lower-cased
    assert body["role"] == "candidate"
    assert "password" not in body and "password_hash" not in body

    with SessionLocal() as db:
        user = db.query(User).one()
        assert user.password_hash != "s3cret-pass"
        assert user.password_hash.startswith("$argon2id$")


def test_register_rejects_duplicate_email_case_insensitive(register):
    assert register(email="asha@example.com").status_code == 201
    res = register(email="ASHA@example.com", role="recruiter")
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "email_taken"


def test_register_validates_input(client):
    res = client.post(
        "/auth/register",
        json={"email": "not-an-email", "password": "short", "full_name": " ", "role": "admin"},
    )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "validation_error"
    fields = {d["field"] for d in res.json()["error"]["details"]}
    assert {"email", "password", "full_name", "role"} <= fields


def test_login_returns_jwt(register, login):
    register()
    res = login()
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] == get_settings().jwt_expire_minutes * 60
    claims = jwt.decode(body["access_token"], get_settings().jwt_secret, algorithms=["HS256"])
    assert claims["role"] == "candidate"


def test_login_wrong_password_and_unknown_email_give_same_error(register, login):
    register()
    wrong_password = login(password="not-the-password")
    unknown_email = login(email="nobody@example.com")
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()
    assert wrong_password.json()["error"] == {
        "code": "invalid_credentials",
        "message": "Incorrect email or password",
    }


def test_me_with_token(client, auth_header):
    res = client.get("/me", headers=auth_header(role="recruiter"))
    assert res.status_code == 200
    assert res.json()["email"] == "asha@example.com"
    assert res.json()["role"] == "recruiter"


def test_me_without_token(client):
    res = client.get("/me")
    assert res.status_code == 401
    assert res.headers["www-authenticate"] == "Bearer"


def test_me_rejects_bad_expired_and_orphan_tokens(client, register):
    register()
    settings = get_settings()
    expired = jwt.encode(
        {"sub": "1", "role": "candidate", "exp": datetime.now(UTC) - timedelta(minutes=1)},
        settings.jwt_secret,
        algorithm="HS256",
    )
    wrong_secret = jwt.encode(
        {"sub": "1", "role": "candidate", "exp": datetime.now(UTC) + timedelta(minutes=5)},
        "some-other-secret-that-is-long-enough-0000000",
        algorithm="HS256",
    )
    user_gone = create_access_token(user_id=999, role="candidate")
    for token in ["garbage", expired, wrong_secret, user_gone]:
        res = client.get("/me", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 401, token


def _role_app() -> FastAPI:
    """A tiny app with one recruiter-only route, to test the require_role helper."""
    role_app = FastAPI()
    register_error_handlers(role_app)

    @role_app.get("/recruiter-only")
    def recruiter_only(user: User = Depends(require_role(Role.RECRUITER))):
        return {"ok": True, "user": user.email}

    return role_app


def test_role_check_allows_recruiter_and_blocks_candidate(auth_header):
    recruiter = auth_header(email="rec@example.com", role="recruiter")
    candidate = auth_header(email="cand@example.com", role="candidate")
    with TestClient(_role_app()) as c:
        assert c.get("/recruiter-only", headers=recruiter).status_code == 200
        res = c.get("/recruiter-only", headers=candidate)
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "forbidden"
        assert c.get("/recruiter-only").status_code == 401
