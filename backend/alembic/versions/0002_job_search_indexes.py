"""job search: full-text search column and indexes for filters and sorting

Revision ID: 0002
Revises: 0001
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # array_to_string() is only STABLE, and generated columns need IMMUTABLE functions.
    # Joining a text[] with spaces never depends on settings, so this wrapper is safe.
    op.execute(
        """
        CREATE FUNCTION jobbridge_skills_text(skills varchar[]) RETURNS text
        LANGUAGE sql IMMUTABLE PARALLEL SAFE
        AS $$ SELECT coalesce(array_to_string(skills, ' '), '') $$
        """
    )
    # Title and skills weigh more (A) than the description (B) when ranking matches.
    op.execute(
        """
        ALTER TABLE jobs ADD COLUMN search_vector tsvector GENERATED ALWAYS AS (
            setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
            setweight(to_tsvector('english', jobbridge_skills_text(skills)), 'A') ||
            setweight(to_tsvector('english', coalesce(description, '')), 'B')
        ) STORED
        """
    )
    op.execute("CREATE INDEX ix_jobs_search ON jobs USING gin (search_vector)")
    # The public search only ever shows open jobs, so the sort indexes are partial.
    op.execute(
        "CREATE INDEX ix_jobs_open_newest ON jobs (created_at DESC, id DESC) "
        "WHERE status = 'open'"
    )
    op.execute(
        "CREATE INDEX ix_jobs_open_salary ON jobs (max_salary DESC, id DESC) "
        "WHERE status = 'open'"
    )
    op.execute(
        "CREATE INDEX ix_jobs_open_type_newest ON jobs (job_type, created_at DESC) "
        "WHERE status = 'open'"
    )
    op.execute("CREATE INDEX ix_jobs_location_lower ON jobs (lower(location))")


def downgrade() -> None:
    for index in (
        "ix_jobs_location_lower",
        "ix_jobs_open_type_newest",
        "ix_jobs_open_salary",
        "ix_jobs_open_newest",
        "ix_jobs_search",
    ):
        op.execute(f"DROP INDEX IF EXISTS {index}")
    op.execute("ALTER TABLE jobs DROP COLUMN search_vector")
    op.execute("DROP FUNCTION jobbridge_skills_text(varchar[])")
