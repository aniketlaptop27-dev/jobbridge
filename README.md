# JobBridge

A full-stack job portal for India's tech hiring. Candidates search jobs, apply with a PDF resume and track every application's status. Recruiters manage their company, post jobs and move applicants through stages.

> **Status: Day 4 of 5.** The API and the web app are working: job search, applying with a PDF resume, the application tracker with notifications, saved jobs, and the recruiter dashboard with the applicant pipeline. A security pass is done, the backend has 100% test coverage, and Playwright tests cover the main journeys end to end. CI and a live deployment come next (the full plan is in `PROJECT_BRIEF.md`).

![JobBridge home page: "Pick a city. Find the job." with city tiles and the newest jobs](docs/screenshots/home.png)

## The problem

Freshers apply to dozens of jobs and lose track of where each application stands, while small recruiting teams juggle applicants in spreadsheets. JobBridge gives both sides one place: candidates see every status change, and recruiters see every applicant for every job.

## What you can do

**Candidates**
- Search by keyword and location from the home page, then narrow down by job type, minimum salary and company, sorted by newest or highest pay. The filters live in the URL, so a search can be bookmarked or shared.
- Browse the companies that are hiring and jump to their jobs.
- Open a job, apply with a PDF resume (checked before upload and again on the server), and see the application's status straight away.
- Track every application, with a timeline of each stage.
- Get a notification when a recruiter moves an application. The bell in the header shows how many are unread.
- Save jobs with the bookmark and come back to them later.

**Recruiters**
- Add a company, then post, edit and close jobs.
- See every job with its applicant count, filtered by open or closed.
- Review applicants, download resumes, and move people through applied → shortlisted → interview → offer, or not selected. Final stages ask for confirmation first.

**Everyone:** light and dark mode (it follows your system setting until you choose), a keyboard-friendly account menu, and layouts that work down to a 375 px phone.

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

## Stack

| Part | Tech |
| --- | --- |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, JWT (PyJWT), Argon2 password hashing |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, Lucide icons, Bricolage Grotesque font (bundled, works offline) |
| Quality | pytest with coverage, Vitest, Playwright, Ruff, ESLint, TypeScript strict mode |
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

After pulling new changes, run `pip install -r requirements-dev.txt`, `alembic upgrade head` and `python -m app.seed --reset` in `backend/`, and `npm install` in `frontend/`.

## API

Open http://localhost:8000/docs to try every endpoint. To call a protected one there, log in with `POST /auth/login`, copy the `access_token`, click **Authorize** and paste it.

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
- **Resumes are judged by their bytes, not their name.** A file must start with `%PDF-`, end with `%%EOF`, stay under 2 MB, and contain no scripts, launch actions or embedded files. It is stored under a random name.
- **Expired sessions end cleanly.** An expired token gets its own error code (`token_expired`). The web app sends you to sign in with a short note, then back to the page you were on.
- Every response carries `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer`.

## Tests

**Backend** (needs the database running):

```bash
cd backend
ruff check . && ruff format --check .
pytest              # prints the coverage report; fails below 80%
```

Tests run against the separate `jobbridge_test` database, apply the real Alembic migrations first, and empty every table after each test.

**Frontend unit tests** cover the helpers: salary formatting, URL filters, session timing, safe redirects, pagination, city colours, stage progress, the resume check and the job form.

```bash
cd frontend
npm run lint && npm test && npm run build
```

**End-to-end tests** (Playwright) click through the real app in Chromium:

1. A new candidate signs up, searches and applies with a PDF.
2. A recruiter posts a job and shortlists that candidate.
3. The candidate sees the notification and the new status.
4. A session runs out mid-visit, and signing in again returns to the same page.

```bash
cd frontend
npx playwright install chromium    # once
npm run test:e2e                   # npx playwright show-report to see the results
```

The run starts its own API on port 8001 and a production build on port 5174, so it doesn't clash with `npm run dev`. It uses the test database, and resets and seeds it before every run. It needs the database running and the backend's `.venv` set up.

## Known limitations

- The login token is kept in the browser's localStorage, which a cross-site scripting bug could read. The app escapes everything it renders and the API is strict about CORS; moving to an httpOnly cookie is a possible later step.
- Pages show the latest data when they load or when you act. The unread count checks every 30 seconds; nothing is pushed live.
- The end-to-end tests run locally; running them in CI comes on Day 5.
- Keyword search matches whole words (with stemming, so "engineers" finds "Engineer"), not partial words like "pyth".
- Resumes are stored on the server's disk under `backend/uploads/`; a cloud deploy will need persistent storage.
- Rate limits are counted in the API process's memory. That's right for one process; several would need a shared store such as Redis.
- Resume checks catch the common dangers, but they don't replace a virus scanner.
- No CI or live deployment yet (Day 5).
