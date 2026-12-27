"""Test setup: a separate PostgreSQL database, migrated with Alembic, emptied after every test.

The test database URL comes from TEST_DATABASE_URL (environment or the repo's .env).
It must be set before the app is imported, because the engine is created at import time.
"""

import os
from pathlib import Path

from dotenv import dotenv_values

_env_file = dotenv_values(Path(__file__).resolve().parents[2] / ".env")
_test_url = os.environ.get("TEST_DATABASE_URL") or _env_file.get("TEST_DATABASE_URL")
if not _test_url:
    raise RuntimeError("Set TEST_DATABASE_URL (see .env.example) before running the tests")
if _test_url == (os.environ.get("DATABASE_URL") or _env_file.get("DATABASE_URL")):
    raise RuntimeError("TEST_DATABASE_URL must point to a different database than DATABASE_URL")
os.environ["DATABASE_URL"] = _test_url
os.environ.setdefault("JWT_SECRET", "test-secret-that-is-long-enough-for-hs256-0000")

import pytest  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from alembic import command  # noqa: E402
from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402

BACKEND_DIR = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="session", autouse=True)
def migrated_database():
    """Start from an empty schema and run the real migrations, so they are tested too."""
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public"))
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", _test_url)
    command.upgrade(cfg, "head")
    yield
    engine.dispose()


@pytest.fixture(autouse=True)
def clean_tables():
    yield
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def register(client):
    def _register(email="asha@example.com", password="s3cret-pass", role="candidate", name=None):
        return client.post(
            "/auth/register",
            json={
                "email": email,
                "password": password,
                "full_name": name or "Asha Patil",
                "role": role,
            },
        )

    return _register


@pytest.fixture
def login(client):
    def _login(email="asha@example.com", password="s3cret-pass"):
        return client.post("/auth/login", json={"email": email, "password": password})

    return _login


@pytest.fixture
def auth_header(register, login):
    def _auth_header(email="asha@example.com", role="candidate"):
        register(email=email, role=role)
        token = login(email=email).json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    return _auth_header
