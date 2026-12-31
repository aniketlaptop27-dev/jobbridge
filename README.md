# JobBridge

A full-stack job portal for India's tech hiring. Candidates search jobs with the salary on every listing, apply with a PDF resume and follow each application through its stages. Recruiters post jobs and move applicants from applied to offer.

**Live demo: https://jobbridge-seven.vercel.app** (API: https://jobbridge-api-f0yb.onrender.com/docs)

> The demo runs on free hosting. After 15 quiet minutes the API goes to sleep, so the first visit can take up to a minute to load. The app shows a "waking up the server" note while it does.

![JobBridge home page: "Pick a city. Find the job." with city tiles and the newest jobs](docs/screenshots/home.png)

## Try it

| Role | Email | Password |
| --- | --- | --- |
| Candidate | `sneha.joshi@example.com` | `JobBridge-Demo-2026` |
| Recruiter | `priya.nair@example.com` | `JobBridge-Demo-2026` |

Sign in as Priya, move one of Sneha's applications to the next stage, then sign in as Sneha and check the bell. Other visitors use the same accounts, so the data may have changed since the last reset.

## The problem

Freshers apply to dozens of jobs and lose track of where each application stands, and many listings hide the pay behind "competitive". Small recruiting teams, meanwhile, juggle applicants in spreadsheets. JobBridge gives both sides one place: every job shows its salary range, candidates see every status change as it happens, and recruiters see every applicant for every job.

## Features

**Candidates**
- Search by keyword and city, then filter by job type, minimum salary (in LPA) and company, sorted by newest or highest pay. Filters live in the URL, so a search can be bookmarked or shared.
- Apply with a PDF resume. It's checked in the browser and again on the server.
- Follow every application on a four-stage track (applied, shortlisted, interview, offer) with dated history.
- Get a notification when a recruiter moves an application; the bell in the header shows the unread count.
- Save jobs with a bookmark, and browse the companies that are hiring.

**Recruiters**
- Add a company, then post, edit and close jobs.
- See each job's applicant count, filtered by open or closed.
- Read and download resumes, and move people through the stages. Only the allowed next stages are offered, and offer and not selected ask for confirmation.

**Everyone:** light and dark mode, keyboard-friendly menus, and layouts that work down to a 375 px phone.

## Architecture

```mermaid
flowchart LR
    browser(["Candidate or recruiter<br/>in a browser"])

    subgraph vercel["Vercel"]
        web["React app<br/>static build"]
    end

    subgraph render["Render (Docker)"]
        api["FastAPI<br/>REST API, JWT auth,<br/>rate limits"]
    end

    subgraph neon["Neon"]
        db[("PostgreSQL 16<br/>users, jobs, applications,<br/>resumes, notifications")]
    end

    repo[("GitHub repo")]
    ci["GitHub Actions<br/>lint, tests, e2e, Docker"]

    browser -- "HTTPS" --> web
    web -- "JSON + Bearer token" --> api
    api -- "SQLAlchemy / psycopg" --> db
    repo -- "every push" --> ci
    repo -. "auto-deploy" .-> web
    repo -. "auto-deploy" .-> api
```

- The **frontend** is a static React build. It talks to the API only, with the JWT in an `Authorization` header.
- The **API** checks every request (auth, role, ownership), applies the application-stage rules, and writes a notification in the same transaction as each status change.
- **PostgreSQL** holds everything, resumes included. Free hosts wipe their disk on restart, and keeping the PDF in the same transaction as the application means a failed apply leaves nothing behind. Job search uses a full-text index.
- **GitHub Actions** runs lint, type checks, unit and API tests, the Playwright journeys and a Docker build on every push and pull request.

## Stack

| Part | Tech |
| --- | --- |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, PyJWT, Argon2 password hashing |
| Frontend | React 18, TypeScript (strict), Vite, Tailwind CSS v4, React Router, TanStack Query, Lucide icons, Bricolage Grotesque |
| Tests | pytest with coverage, Vitest, Playwright |
| Quality | Ruff, ESLint, TypeScript checks, GitHub Actions |
| Run and deploy | Docker (multi-stage, non-root), Docker Compose, Render, Vercel, Neon |

## Run it locally

### Everything in Docker (one command)

You need Docker Desktop.

```bash
cp .env.example .env          # then set JWT_SECRET and SEED_USER_PASSWORD
docker compose up --build
```

Open http://localhost:8080. The API is on http://localhost:8000 (docs at `/docs`). The first start runs the migrations and loads the demo data. Sign in with the demo emails above and your `SEED_USER_PASSWORD`.

### For development

You need Python 3.12, Node.js 20+ and Docker Desktop (for PostgreSQL).

```bash
cp .env.example .env               # set JWT_SECRET and SEED_USER_PASSWORD
docker compose up -d db            # PostgreSQL only (creates jobbridge and jobbridge_test)

cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
alembic upgrade head
python -m app.seed                 # demo data; --reset starts over
uvicorn app.main:app --reload      # http://localhost:8000

cd ../frontend                     # in a second terminal
npm install
npm run dev                        # http://localhost:5173
```

Demo users (password = your `SEED_USER_PASSWORD`): recruiters `priya.nair@example.com` and `rohan.kulkarni@example.com`; candidates `sneha.joshi@example.com`, `arjun.reddy@example.com` and `meera.iyer@example.com`.

After pulling changes: `pip install -r requirements-dev.txt`, `alembic upgrade head` and `python -m app.seed --reset` in `backend/`, and `npm install` in `frontend/`.

## Tests

| Suite | What it covers | Run it |
| --- | --- | --- |
| Backend (pytest) | Every endpoint, the stage rules, permissions, uploads, rate limits, races between two requests; 100% line and branch coverage, and the run fails below 80% | `cd backend && pytest` |
| Frontend unit (Vitest) | URL filters, salary formatting, session timing, safe redirects, resume checks, city colours, stage progress | `cd frontend && npm test` |
| End-to-end (Playwright) | A candidate signs up and applies; a recruiter posts a job and shortlists them; the candidate sees the notification; an expired session returns you to the same page | `cd frontend && npx playwright install chromium` once, then `npm run test:e2e` |
| Lint and types | Ruff (lint and format), ESLint, `tsc -b` | `ruff check . && ruff format --check .` and `npm run lint && npx tsc -b` |

The backend tests use the separate `jobbridge_test` database, run the real migrations first and empty every table after each test. The end-to-end run starts its own API (port 8001) and a production build (port 5174) against that test database, resetting and seeding it first, so it can run while `npm run dev` is open.

CI runs all of this, plus a Docker build of the whole app, on every push and pull request: see `.github/workflows/ci.yml`.

## Screenshots

| Job search | Job page and apply |
| --- | --- |
| ![Job search with filters](docs/screenshots/jobs.png) | ![Job page with the apply panel](docs/screenshots/job-detail.png) |

| Recruiter dashboard | Applicants and their history |
| --- | --- |
| ![Recruiter dashboard with stats and jobs table](docs/screenshots/recruiter-dashboard.png) | ![Applicants with stage dropdowns and history](docs/screenshots/applicants.png) |

| Notifications | Saved jobs |
| --- | --- |
| ![Notifications with the unread one marked](docs/screenshots/notifications.png) | ![Saved jobs with bookmarks](docs/screenshots/saved-jobs.png) |

| Dark mode | Home (phone) | My applications (phone) |
| --- | --- | --- |
| ![Home page in dark mode](docs/screenshots/home-dark.png) | ![Home page on a phone](docs/screenshots/home-mobile.png) | ![Candidate's applications on a phone](docs/screenshots/my-applications-mobile.png) |

## API

Open http://localhost:8000/docs to try every endpoint. To call a protected one there, sign in with `POST /auth/login`, copy the `access_token`, click **Authorize** and paste it.

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/health` | anyone | API and database status (503 if the database is down) |
| POST | `/auth/register` | anyone | Create a candidate or recruiter account |
| POST | `/auth/login` | anyone | Returns a JWT access token |
| GET | `/me` | signed in | The signed-in user |
| GET | `/jobs` | anyone | Search open jobs: `q`, `location`, `job_type`, `min_salary`, `company_id`, `sort` (`newest` or `salary`), `page`, `page_size` |
| GET | `/jobs/locations` | anyone | Locations with open jobs, most jobs first |
| GET | `/jobs/cities` | anyone | Open jobs and best pay per location, for the home page tiles |
| GET | `/jobs/{id}` | anyone | One job, including closed ones |
| GET | `/companies` | anyone | Companies with open jobs, with how many |
| POST | `/jobs/{id}/applications` | candidate | Apply with a PDF resume (form field `resume`, max 2 MB) |
| GET | `/me/applications` | candidate | My applications with status history |
| GET | `/me/notifications` | signed in | My 50 newest notifications |
| GET | `/me/notifications/unread-count` | signed in | How many are unread |
| POST | `/me/notifications/{id}/read` | signed in | Mark one as read |
| POST | `/me/notifications/read-all` | signed in | Mark all as read |
| GET | `/me/saved-jobs` | candidate | My saved jobs, newest first |
| PUT | `/me/saved-jobs/{id}` | candidate | Save a job (saving twice is fine) |
| DELETE | `/me/saved-jobs/{id}` | candidate | Remove a saved job |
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

## Security

- **Sign-in and sign-up are rate limited:** 10 sign-in attempts per minute for one email from one address, three times that from one address across all emails, and 10 sign-ups per hour from one address. Going over answers 429 with a `Retry-After` header. The limits are settings (`LOGIN_RATE_LIMIT`, `REGISTER_RATE_LIMIT`).
- **CORS allows only the exact origins in `CORS_ORIGINS`.** The API refuses to start if that setting holds `*`, a path or a trailing slash.
- **Errors never show internals.** A crash answers with a plain message, and the details go to the server log only.
- **Resumes are judged by their bytes, not their name.** A file must start with `%PDF-`, end with `%%EOF`, stay under 2 MB, and contain no scripts, launch actions or embedded files. It is stored in the database, never under the uploaded file name.
- **Expired sessions end cleanly.** An expired token gets its own error code (`token_expired`). The web app sends you to sign in with a short note, then back to the page you were on.
- Every response carries `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer`.

## Deployment

The live demo runs on free plans: the frontend on Vercel, the API on Render (built from `backend/Dockerfile`, configured by `render.yaml`) and PostgreSQL on Neon. The container runs the migrations on every start and loads the demo data into an empty database. [`docs/DEPLOY.md`](docs/DEPLOY.md) has the step-by-step setup.

## Known limitations

- **Cold starts:** the free API sleeps after 15 idle minutes and takes up to a minute to wake.
- **Shared demo accounts:** anyone can change the demo data. Reset it with `python -m app.seed --reset` against the live database.
- **Token storage:** the sign-in token sits in `localStorage`, which a cross-site scripting bug could read. The app escapes everything it renders and CORS is strict; an httpOnly cookie would be the next step.
- **Polling, not live updates:** the unread count checks every 30 seconds.
- **In-memory rate limits:** fine for the single API process the demo runs; several processes would need Redis.
- **Resume checks:** they catch scripts and embedded files, but they don't replace a virus scanner.
- **Search:** it matches whole words (with stemming, so "engineers" finds "Engineer"), not partial words like "pyth".

## Future ideas

- Email notifications, and a weekly digest of new jobs matching a saved search.
- Recruiter notes and interview scheduling on each applicant.
- Resume parsing to pre-fill a candidate profile and suggest matching jobs.
- Object storage (S3 or R2) for resumes once files get bigger.
- A nightly job that resets the demo data.
