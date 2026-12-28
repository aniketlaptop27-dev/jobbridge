# Build log

## Day 1: Foundation and auth (2026-12-28)

**Built**
- Monorepo scaffold: `backend/`, `frontend/`, `docker-compose.yml` for PostgreSQL 16 (creates a separate `jobbridge_test` database), `.env.example`, `.gitignore`, Ruff and ESLint configs.
- Database: users, companies, jobs, applications and application status history, in one Alembic migration. Salaries are whole rupees per year, with database checks that min ≥ 0 and max ≥ min. One application per job per candidate is a unique constraint, not just app logic.
- Auth: register, login returning a JWT (60 min), `GET /me`, and a `require_role(...)` dependency for recruiter-only or candidate-only routes.
- `GET /health` reports API and database status, and returns 503 when the database is down.
- Seed script: 2 recruiters, 3 fictional companies, 20 Indian tech jobs (Bengaluru, Pune, Hyderabad, Remote; 2 closed), 3 candidates. Safe to run twice; `--reset` starts over.
- 12 pytest tests: register, duplicate email (case-insensitive), validation, login, wrong password, `/me` with and without a token, expired/forged/orphan tokens, role check, health up and down, seed data.
- Minimal frontend: shows JobBridge and live API health (online, database down, unreachable), rechecks every 15 seconds.

**Decision: Argon2id for passwords, via pwdlib.** bcrypt silently ignores anything past 72 bytes and OWASP lists Argon2id as its first choice. Login also runs one hash check even when the email doesn't exist, and returns the same error for a wrong email or a wrong password, so nobody can find out which emails are registered.

**Problems and fixes**
- *Downgrade left PostgreSQL enum types behind*, so a second `upgrade` would fail. Added explicit enum drops to the migration and checked upgrade → downgrade → upgrade.
- *`npm install` failed with a peer conflict*: the current `@vitejs/plugin-react` needs Vite 8, and I had pinned Vite 7. Moved to Vite 8.
- *Two test warnings* (Starlette's httpx deprecation and Alembic's `path_separator`). Fixed both, and the suite now passes with warnings treated as errors.
- *Docker isn't available in this build environment*, so everything was verified against a local PostgreSQL 16 instead. `docker compose up -d` should be run once on a real machine to confirm the compose file.

**Next (Day 2):** job endpoints for recruiters, public job search with filters and pagination, applications with PDF resume upload, the applicant view and status changes with history, and a consistent error format.

## Day 2: Jobs and applications API (2026-12-28)

**Built**
- **One error format** for every error, including FastAPI's own validation errors, unknown routes, wrong methods and crashes: `{"error": {"code", "message", "details"?}}`. Each case has a stable code (`job_closed`, `already_applied`, `invalid_status_transition`, `file_too_large` and so on). `/` now redirects to `/docs`.
- **Recruiter jobs:** add and list companies; create, edit (partial), close and list my jobs with applicant counts. Recruiters can only touch jobs of companies they own. An edit is checked against the saved values, so raising `min_salary` above the stored `max_salary` fails.
- **Public search:** keywords across title, skills and description, plus location, job type and minimum salary filters, sort by newest or salary, and pagination with `total` and `pages`. Only open jobs are listed; a closed job's own page still loads.
- **Applications:** a candidate applies once per job with a PDF resume. The checks are the content type, the file's first bytes (`%PDF-`) and a 2 MB limit enforced while streaming. Files are stored under `uploads/` with a random 32-character name. Candidates list their applications with full status history.
- **Applicant pipeline:** recruiters list applicants per job, download resumes, and move applications through applied → shortlisted → interview → offer, or to rejected. Every change writes a history row with who and when. Illegal moves (offer back to applied, skipping stages, leaving a final status) return 409 and write nothing. The applicant view also returns the allowed next statuses, ready for Day 3's dropdown.
- **Seed:** 6 sample applications at different stages, each with a small real PDF resume.
- **Tests:** 84 in total (72 new). Every endpoint is covered, including the key permission cases: a candidate can't post jobs, recruiter B can't see recruiter A's applicants or resumes, and a closed job can't be applied to.

**Indexes and why**

| Index | Used for | Why this shape |
| --- | --- | --- |
| `ix_jobs_search`: GIN on a generated `search_vector` column | keyword search | PostgreSQL full-text search with stemming. Title and skills are weighted above the description. A stored, generated column means it's never out of date and isn't recomputed on every query. |
| `ix_jobs_open_newest`: `(created_at DESC, id DESC) WHERE status = 'open'` | default sort | The search only ever shows open jobs, so a partial index is smaller and matches the query exactly. `id` breaks ties so pages never repeat or skip a job. |
| `ix_jobs_open_salary`: `(max_salary DESC, id DESC) WHERE status = 'open'` | salary sort and `min_salary` filter | Same idea for the other sort order. |
| `ix_jobs_open_type_newest`: `(job_type, created_at DESC) WHERE status = 'open'` | job type filter | Helps when a type is rare. With only 4 values, PostgreSQL often prefers the newest-first index instead, which is fine. |
| `ix_jobs_location_lower`: `lower(location)` | location filter | The filter is case-insensitive (`pune` = `Pune`), so the index stores lowercased values. |

I checked them on a scratch database with 100,000 jobs. The first page sorted by newest took 0.07 ms with the index and 22.8 ms without it. A keyword search's first page took 0.06 ms against 19.5 ms. Counting keyword matches for `total` used the GIN index (11.7 ms for 12,856 matches).

**Decision: other recruiters' data answers 404, not 403.** A 403 confirms the job or application exists. A 404 reveals nothing, so ids can't be probed. A candidate calling a recruiter-only route still gets 403, because that's about their role, not about someone else's data.

**Problems and fixes**
- *Status history came back in the wrong order in the seed data.* All of an application's history rows were written in one transaction, so they shared the same `changed_at`, and sorting by time alone gave a random order. The history now sorts by time, then id. A seed test caught it.
- *`alembic check` wanted to drop the new indexes*, because they existed in the migration but not in the model. Declared them in the model too, so future autogenerated migrations leave them alone.
- *`Result.tuples()` is deprecated in SQLAlchemy 2.1.* Tests treat warnings as errors, so this failed the run. Replaced it with plain row unpacking.
- *The first 100,000-row benchmark ran on an empty table*: the insert failed on a `text[]` vs `varchar[]` cast and the plans ran anyway. Fixed the cast and reran; the numbers above are from the full table.

**Next (Day 3):** the frontend: job search with filters in the URL, job detail, register and login, the candidate dashboard with a status timeline, and the recruiter dashboard with job forms and the applicants table.
