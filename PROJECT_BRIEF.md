# JobBridge: project plan

My plan for building JobBridge in five daily stages. Each day starts by rereading this file and `BUILDLOG.md`.

## Project

JobBridge is a full-stack job portal.

- **Users:** candidates (search jobs, apply with a PDF resume, track status) and recruiters (company profile, post/edit/close jobs, review applicants, move them through stages).
- **Stack:** monorepo with `backend/` (Python 3.12, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, pytest, Ruff) and `frontend/` (React 18, TypeScript, Vite, Tailwind, React Router, TanStack Query, ESLint). `docker-compose.yml` runs the whole app (or just PostgreSQL for development).
- **Plan:**
  1. Day 1: foundation + auth
  2. Day 2: jobs and applications API
  3. Day 3: frontend
  4. Day 4: quality + end-to-end tests
  5. Day 5: CI, deploy and docs

## How I work on it

- One feature at a time. Before the day ends, all tests and lint must pass.
- Commit after each working feature, with a commit message written as a plain sentence that says what changed (no `feat:`-style prefixes).
- `README.md` stays short and accurate: what it is, the problem, stack, how to run, screenshots, known limitations.
- `BUILDLOG.md` gets one entry per day: date, what was built, one decision and why, problems hit and how they were fixed, what's next.
- Secrets live only in `.env` (gitignored). `.env.example` lists every setting with fake values.
- Think twice before anything hard to undo: creating accounts, paid services, or a design choice that is costly to change later.
- End of day: run every check, update `README.md` and `BUILDLOG.md`, show what is done and what is not, then stop. Do not start the next day's work.

## Day 1 tasks

1. Scaffold the monorepo, `docker-compose.yml` for PostgreSQL, `.gitignore`, `.env.example`, Ruff and ESLint configs.
2. Database models with an Alembic migration: User (email unique, hashed password, role candidate|recruiter), Company (owned by a recruiter), Job (title, description, location, job_type, min/max salary in INR, skills, status open|closed, created_at), Application (job, candidate, resume path, status applied|shortlisted|interview|offer|rejected, unique per job+candidate), ApplicationStatusHistory.
3. Auth: register, login returning a JWT, `GET /me`. Hash passwords with bcrypt/argon2. Role check helper for routes.
4. `GET /health`, and a seed script with 2 recruiters, 3 companies, 20 realistic Indian tech jobs (Bengaluru, Pune, Hyderabad, remote) and 3 candidates.
5. pytest: register, duplicate email, wrong password, `/me` with and without a token, role check.
6. Minimal frontend that builds and shows "JobBridge" and the API health status.
7. `README.md` (first version) and `BUILDLOG.md` (Day 1 entry).
