from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
# The repo root holds the single .env file shared by docker-compose and the backend.
ROOT_ENV = BACKEND_DIR.parent / ".env"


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
