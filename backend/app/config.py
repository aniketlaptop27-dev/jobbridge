import re
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
# The repo root holds the single .env file shared by docker-compose and the backend.
ROOT_ENV = BACKEND_DIR.parent / ".env"


_ORIGIN = re.compile(r"https?://[A-Za-z0-9.-]+(:\d{1,5})?")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT_ENV, extra="ignore")

    database_url: str = "postgresql+psycopg://jobbridge:jobbridge@localhost:5432/jobbridge"
    jwt_secret: str = Field(min_length=32)
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = Field(default=60, gt=0)
    cors_origins: str = "http://localhost:5173"
    seed_user_password: str | None = None
    # Where resumes are stored. Relative paths are resolved from backend/.
    upload_dir: Path = Path("uploads")
    max_resume_bytes: int = 2 * 1024 * 1024  # 2 MB
    # Sign-in attempts per minute for one email from one address. One address gets 3x this
    # across all emails. Sign-ups per hour from one address.
    login_rate_limit: int = Field(default=10, gt=0)
    register_rate_limit: int = Field(default=10, gt=0)

    @field_validator("cors_origins")
    @classmethod
    def _exact_origins_only(cls, value: str) -> str:
        """Each origin must be exact, like https://jobbridge.example.com. No "*", paths or
        trailing slashes: the browser compares origins as exact strings, and a wildcard would
        let any website call the API from a visitor's browser."""
        for origin in (o.strip() for o in value.split(",")):
            if origin and not _ORIGIN.fullmatch(origin):
                raise ValueError(f"CORS_ORIGINS has an invalid origin: {origin!r}")
        return value

    @property
    def upload_path(self) -> Path:
        path = self.upload_dir if self.upload_dir.is_absolute() else BACKEND_DIR / self.upload_dir
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
