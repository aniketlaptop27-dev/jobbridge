"""keep resumes in the database instead of on disk

Free hosting wipes the disk on restart, so resumes move into a `resumes` table. Existing
resume files are copied in; an application whose file is already gone simply gets no row
(downloading it answers 404, as before).

Revision ID: 0004
Revises: 0003
"""

import os
from collections.abc import Sequence
from pathlib import Path

import sqlalchemy as sa

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

BACKEND_DIR = Path(__file__).resolve().parents[2]


def _upload_dir() -> Path:
    """Where 0001-0003 kept the files: UPLOAD_DIR, relative to backend/ unless absolute."""
    path = Path(os.environ.get("UPLOAD_DIR", "uploads"))
    return path if path.is_absolute() else BACKEND_DIR / path


def upgrade() -> None:
    op.create_table(
        "resumes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "application_id",
            sa.Integer(),
            sa.ForeignKey("applications.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("content", sa.LargeBinary(), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )

    conn = op.get_bind()
    folder = _upload_dir()
    resumes = sa.table(
        "resumes",
        sa.column("application_id", sa.Integer),
        sa.column("content", sa.LargeBinary),
        sa.column("size_bytes", sa.Integer),
    )
    for application_id, name in conn.execute(sa.text("SELECT id, resume_path FROM applications")):
        file = folder / Path(name).name  # only ever a plain file name
        if file.is_file():
            data = file.read_bytes()
            conn.execute(
                resumes.insert().values(
                    application_id=application_id, content=data, size_bytes=len(data)
                )
            )

    op.drop_column("applications", "resume_path")


def downgrade() -> None:
    op.add_column(
        "applications",
        sa.Column("resume_path", sa.String(300), nullable=False, server_default="missing.pdf"),
    )
    conn = op.get_bind()
    folder = _upload_dir()
    folder.mkdir(parents=True, exist_ok=True)
    rows = conn.execute(sa.text("SELECT application_id, content FROM resumes"))
    for application_id, content in rows:
        name = f"restored-{application_id}.pdf"
        (folder / name).write_bytes(content)
        conn.execute(
            sa.text("UPDATE applications SET resume_path = :name WHERE id = :id"),
            {"name": name, "id": application_id},
        )
    op.alter_column("applications", "resume_path", server_default=None)
    op.drop_table("resumes")
