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
