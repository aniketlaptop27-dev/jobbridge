# JobBridge

A full-stack job portal for India's tech hiring. Candidates search jobs, apply with a PDF resume and track every application's status. Recruiters manage their company, post jobs and move applicants through stages.

> **Status: Day 2 of 5.** The full API is built and tested: sign-in, job posting and search, applications with PDF resumes, and the recruiter's applicant pipeline. The frontend pages arrive on Day 3 (the full plan is in `PROJECT_BRIEF.md`).

![JobBridge home page showing the API online](docs/screenshots/day1-home.png)

## The problem

Freshers apply to dozens of jobs and lose track of where each application stands, while small recruiting teams juggle applicants in spreadsheets. JobBridge gives both sides one place: candidates see every status change, and recruiters see every applicant for every job.

## Stack

| Part | Tech |
| --- | --- |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, JWT (PyJWT), Argon2 password hashing |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query |
| Quality | pytest, Ruff, ESLint, TypeScript strict mode |
| Local infra | Docker Compose for PostgreSQL |

## Run it locally

You need Python 3.12, Node.js 20+ and Docker Desktop.

```bash
# 1. Settings: copy the example and change JWT_SECRET and SEED_USER_PASSWORD
cp .env.example .env

# 2. Database (creates jobbridge and jobbridge_test)
docker compose up -d

# 3. Backend
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
alembic upgrade head
python -m app.seed                 # demo data; add --reset to start over
uvicorn app.main:app --reload      # http://localhost:8000, API docs at /docs

# 4. Frontend (new terminal)
cd frontend
npm install
npm run dev                        # http://localhost:5173
```

Demo users (password = your `SEED_USER_PASSWORD`): recruiters `priya.nair@example.com` and `rohan.kulkarni@example.com`, candidates `sneha.joshi@example.com`, `arjun.reddy@example.com` and `meera.iyer@example.com`. The seed also creates 6 applications at different stages, each with a small sample resume.

If you seeded on Day 1, run `alembic upgrade head` and then `python -m app.seed --reset` to get the Day 2 data.

## API

Open http://localhost:8000/docs to try every endpoint. To call a protected one there, log in with `POST /auth/login`, copy the `access_token`, click **Authorize** and paste it.

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/health` | anyone | API and database status (503 if the database is down) |
| POST | `/auth/register` | anyone | Create a candidate or recruiter account |
| POST | `/auth/login` | anyone | Returns a JWT access token |
| GET | `/me` | signed in | The signed-in user |
| GET | `/jobs` | anyone | Search open jobs: `q`, `location`, `job_type`, `min_salary`, `sort` (`newest` or `salary`), `page`, `page_size` |
| GET | `/jobs/{id}` | anyone | One job, including closed ones |
| POST | `/jobs/{id}/applications` | candidate | Apply with a PDF resume (form field `resume`, max 2 MB) |
| GET | `/me/applications` | candidate | My applications with status history |
| GET | `/recruiter/companies` | recruiter | My companies |
| POST | `/recruiter/companies` | recruiter | Add a company |
| GET | `/recruiter/jobs` | recruiter | My jobs with applicant counts; optional `status` filter |
| POST | `/recruiter/jobs` | recruiter | Post a job for one of my companies |
| GET | `/recruiter/jobs/{id}` | recruiter | One of my jobs |
| PATCH | `/recruiter/jobs/{id}` | recruiter | Edit a job (send only the fields that change) |
| POST | `/recruiter/jobs/{id}/close` | recruiter | Stop accepting applications |
| GET | `/recruiter/jobs/{id}/applications` | recruiter | Applicants for my job; optional `status` filter |
| GET | `/recruiter/applications/{id}` | recruiter | One applicant with full history |
| GET | `/recruiter/applications/{id}/resume` | recruiter | Download the resume PDF |
| PATCH | `/recruiter/applications/{id}/status` | recruiter | Move to the next stage (see below) |

**Application stages:** applied → shortlisted → interview → offer, and any open stage can go to rejected. Offer and rejected are final. Every change is saved with who made it and when.

**Errors** always look like this, with a stable `code` the frontend can check:

```json
{"error": {"code": "invalid_status_transition", "message": "Can't move an application from offer to applied. Allowed next: none, this status is final"}}
```

Validation errors (422) also include `details`, a list of `{field, message}`. Other recruiters' jobs and applicants answer 404, so their ids can't be discovered.

## Checks

```bash
cd backend && ruff check . && ruff format --check . && pytest
cd frontend && npm run lint && npm run build
```

Tests run against the separate `jobbridge_test` database, apply the real Alembic migrations first, and empty every table after each test.

## Known limitations

- No frontend pages for search, applying or dashboards yet (Day 3).
- Keyword search matches whole words (with stemming, so "engineers" finds "Engineer"), not partial words like "pyth".
- Resumes are stored on the server's disk under `backend/uploads/`; a cloud deploy will need persistent storage.
- No rate limiting on sign-in or uploads yet (Day 4).
- No CI or live deployment yet (Day 5).
