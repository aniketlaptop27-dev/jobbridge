# JobBridge

A full-stack job portal for India's tech hiring. Candidates search jobs, apply with a PDF resume and track every application's status. Recruiters manage their company, post jobs and move applicants through stages.

> **Status: Day 1 of 5.** The database, sign-in and API health check are built and tested. Job search, applications and the dashboards arrive over the next days (see `PROJECT_BRIEF.md`).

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

Demo users (password = your `SEED_USER_PASSWORD`): recruiters `priya.nair@example.com` and `rohan.kulkarni@example.com`, candidates `sneha.joshi@example.com`, `arjun.reddy@example.com` and `meera.iyer@example.com`.

## API so far

| Method | Path | Auth | What it does |
| --- | --- | --- | --- |
| GET | `/health` | none | API and database status (503 if the database is down) |
| POST | `/auth/register` | none | Create a candidate or recruiter account |
| POST | `/auth/login` | none | Returns a JWT access token |
| GET | `/me` | Bearer token | The signed-in user |

## Checks

```bash
cd backend && ruff check . && ruff format --check . && pytest
cd frontend && npm run lint && npm run build
```

Tests run against the separate `jobbridge_test` database, apply the real Alembic migrations first, and empty every table after each test.

## Known limitations

- No job, application or company endpoints yet (Day 2).
- No rate limiting on sign-in yet (Day 4).
- No CI or live deployment yet (Day 5).
