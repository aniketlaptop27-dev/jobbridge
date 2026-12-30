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


## Day 3: Frontend (2026-12-28)

**Built**
- **Design: "city blocks".** Each city has its own colour: peacock for Bengaluru, chilli red for Hyderabad, marigold for Pune and indigo for Remote. Colour only ever means a city, on the home page tiles, the dot next to a city name, the bar on each job row and the header of the job page. Everything else is ink on white, with Bricolage Grotesque as the only typeface (bundled, works offline). Colours are CSS variables, so dark mode is one switch. It follows the system setting until you choose, is remembered, and is applied before the first paint, so pages don't flash white.
- **Home page:** "Pick a city. Find the job." with the search bar, a few quick searches, and a 2×2 block of city tiles showing each city's open jobs and best pay, live from a new `/jobs/cities` endpoint. Below that, the newest jobs as rows (city, type, salary), and an employer section.
- **Jobs page:** keyword and city search, filters for job type, minimum salary in LPA and company (a sidebar on desktop, a "Filters (n)" panel on phones), sort, a results count and page numbers. Every filter lives in the URL, so a refresh, the back button or a shared link gives the same results. The heading follows the filters ("Jobs in Pune", "Jobs at Kaveri Fintech").
- **Job page:** a header block in the city's colour with the salary, city, type and posted date, then the description, skills and the company. The apply panel adapts: a sign-in link for visitors, a resume upload for candidates (PDF, 2 MB and empty file checked in the browser, then again on the server), the current status if you've applied, or a note for recruiters and closed jobs.
- **Companies page** (from a new public `/companies` endpoint) and a **For employers** page that leads to a recruiter sign-up with the role already chosen.
- **Sign in and sign up**, with field-level errors from the API. After signing in you return to the page you came from, and only paths on this site are allowed there.
- **My applications:** each application shows a four-part track (Applied, Shortlisted, Interview, Offer) filled up to where it is now. A rejection shows how far it got. The full history with dates is one click away.
- **Recruiter pages:**
  - the dashboard, with stats, an open/closed filter, a table on desktop and rows on phones, and closing a job with confirmation
  - the job form, with salary in LPA and errors next to each field
  - the applicants page, with the same stage track per applicant, only the allowed next stages in the dropdown, a confirmation before offer or not selected, and resume downloads named after the candidate
- **Header:** nav with an underline on the current page, the dark mode toggle, Sign in and Create account, an account menu when signed in, and a menu button on phones.
- **Sessions:** the token is checked on page load. When it expires or the API answers 401, you're signed out with a "session expired" message.
- **Tests:** 32 Vitest unit tests for the helpers, including city colours and stage progress. Backend at 90 tests (6 new, for locations, cities, companies, the company filter and the resume file name header).

**Decisions**
- *A look of its own instead of a template.* My first pass followed a typical job-board layout: purple buttons, rounded cards, a gradient banner. It worked, but it looked like every other template. I mocked up five directions and picked the one built on something specific to this site: Indian tech jobs are chosen by city first. Then I kept the rule strict: colour means city, nothing else.
- *Company monograms stay neutral.* Coloured monograms would compete with the city colours, so companies get grey monograms that differ by corner shape instead.
- *Honest numbers only.* The tiles, counts and "best pay" figures come from the API. There are no made-up "50,000+ jobs" claims or logos of companies that aren't on the site.
- *Native HTML controls under the custom styling.* The confirmation is a `<dialog>` (the browser traps focus and handles Escape), filters are radios and selects, and histories use `<details>`. The one custom widget is the account menu, built to the ARIA menu-button pattern: the arrow keys, Home and End move between items, and Escape closes it and returns focus to the button.

**Problems and fixes**
- *The app crashed when moving from the home page to the Jobs page:* "n is not a function" in production, "destroy is not a function" in dev mode. The scroll-to-top effect was written `useEffect(() => window.scrollTo(0, 0))`, and newer Chrome returns a Promise from `scrollTo`. React took that as a cleanup function and crashed when calling it. Braces around the body fixed it.
- *The recruiter header was 3 px wider than a phone screen* once the account menu replaced the sign-in buttons. Smaller gaps on phones fixed it.
- *"Hyderabad" pushed its tile's pay line onto two lines on phones.* Phone tiles now use equal columns and the shorter "Up to ₹26 LPA".
- *Lint caught helpers exported from component files* (which breaks fast refresh). I moved them to `lib/`.
- *Checked in a real browser at 1440 px and 375 px, in light and dark mode:* every page fits a phone with no sideways scrolling, and the console shows no errors.

**Next (Day 4):** security pass (rate limits, stricter upload checks, CORS), in-app notifications and saved jobs, Playwright end-to-end tests for the main journeys, 80%+ backend coverage.


## Day 4: Security, notifications, saved jobs and end-to-end tests (2026-12-29)

**Built**
- **Security pass** (details under "What I checked" below): rate limits on sign-in and sign-up, exact-origin CORS checked at startup, plain error messages with no internals, stricter resume checks, a separate `token_expired` error, and security headers on every response.
- **Notifications:** when a recruiter moves an application, the candidate gets a notification, saved in the same transaction as the status change. The header shows a bell with the unread count (checked every 30 seconds). The notifications page marks one as read when you open it, or all at once. Messages are written from the stored status when they're read, for example "Deccan Data Systems shortlisted you for Machine Learning Engineer."
- **Saved jobs:** a bookmark on job rows and on the job page, and a Saved jobs page. Saving twice is harmless (one row per candidate and job). A job closed after you saved it stays in the list, marked closed, but a closed job can't be newly saved.
- **Migration 0003** adds both tables, with a partial index on unread notifications so the header's count stays cheap. The seed now adds 7 notifications and 3 saved jobs.
- **End-to-end tests:** 4 Playwright tests in Chromium. A new candidate signs up, searches and applies; a recruiter posts a job and shortlists them; the candidate sees the notification and the new status; and a session that runs out mid-visit returns you to the same page after signing in. The run starts its own API and a production build on separate ports, against the test database, which it resets and seeds first.
- **Coverage:** the backend prints a coverage report on every test run and fails below 80%. It was already at 96% (with branch coverage), and new tests for the rare paths brought it to 100% of lines and branches (only the `if __name__ == "__main__":` guard is excluded): two applies racing each other, a database failure after the resume is stored, two sign-ups with the same email at once, a resume missing from disk, and the seed's command-line options.
- **Tests:** backend 147 (57 more than Day 3), frontend unit 40 (8 more), end-to-end 4.

**What I checked (security)**
- *Rate limits:* sign-in allows 10 attempts per minute per email and address, and 30 per minute per address across all emails. Sign-up allows 10 per hour per address. Over the limit, the API answers 429 with `Retry-After` and a message like "Too many attempts. Try again in 57 seconds." Tests cover each limit, the window sliding, case changes in the email not dodging it, and old entries being cleared from memory.
- *CORS:* only exact origins from `CORS_ORIGINS`. `*`, paths and trailing slashes stop the API from starting. A preflight from another site gets no CORS headers, and credentials are never allowed.
- *Error bodies:* a test route that crashes with a "password" in its exception text gets a plain 500. The response has no exception text, type or traceback, and `debug` stays off.
- *Uploads:* a PNG renamed to `.pdf` with a PDF content type is refused (415), as is a PDF without `%%EOF`, or one with `/JavaScript`, `/JS`, `/Launch` or `/EmbeddedFile`. A marker split across two read chunks is still found, and names that only start the same way (`/JSFont`) are allowed. The browser now also checks the first bytes before uploading.
- *Tokens:* an expired token answers `token_expired`, and a forged or garbled one answers `not_authenticated`. A token "signed" with the `none` algorithm is refused. In the web app, an expired session sends you to sign in with a note, and then back.

**Decision: notification messages are built when read, not stored.** The table keeps the new status and the application. The sentence is written from those when the list is loaded. That keeps the wording in one place, lets it change later without touching old rows, and means a job renamed after the fact shows its current title.

**Bugs the tests found**

1. *Signing up and then reloading the page signed you out.* Found by the first end-to-end test, which reloads right after sign-up.
   - **Cause:** two problems together. The session check (`GET /me`) ran again on every page change, not once per load, because it depended on React Router's `navigate`, which changes after each navigation. And when that check failed for any reason, the app deleted the stored token. The reload cut one of those repeated checks off mid-request, the browser reported a network error, and the app treated that as a bad token.
   - **Fix:** the check now runs once per page load (with `navigate` read through a ref), and only a real 401 from the API deletes the token. A dropped connection keeps it. A unit test covers which errors count, and a quick count showed the `/me` calls during four page changes went from 4 to 0.
2. *A computer whose clock ran fast could never stay signed in.* Found by the session-expiry test, which moves the browser's clock forward an hour.
   - **Symptom:** after signing in again, the user was immediately signed out, and the sign-in link pointed back at itself.
   - **Cause:** the app compared the token's expiry (server time) with the computer's clock. With the clock an hour ahead, every fresh token already looked expired. The same check also threw away valid stored tokens on reload.
   - **Fix:** after sign-in, the app times the session by the token's own lifetime (`exp − iat`, one hour), which doesn't depend on the local clock. Stored tokens are always checked with the API instead of being judged locally. An expiry on the sign-in page keeps that page's original `next` instead of nesting it.

Other fixes from today's tests and checks:
- After applying, "Application sent" was never visible, because the panel switched to "Your application" and removed the form that held the message. The confirmation now lives in the panel.
- When a session ran out on a signed-in-only page, the page guard redirected first, without the "session expired" note. The guard now knows about the expiry.
- Vite allows only one dev server per project, so the end-to-end run failed whenever `npm run dev` was open. The run now uses a production build with `vite preview`, which also means it tests what gets deployed.
- The grey "Applied" badge disappeared on the grey apply panel; it has an outline now. On phones, the new bell pushed the signed-in header 19 px past the screen; the dark-mode switch moved into the phone menu.

**Next (Day 5):** CI on GitHub Actions (lint, unit and end-to-end tests, build), deployment, and final docs.


## Day 5: Docker, CI and the live demo (2026-12-29)

**Built**
- **Docker:** a multi-stage image for each side, both running as non-root users.
  - **API:** the dependencies go into a virtual environment in a build stage, and only that and the code are copied into a slim runtime image that runs as an `app` user. On start it runs the migrations, loads the demo data if `SEED_DEMO_DATA=true` (into an empty database only, so restarts are safe), then starts uvicorn on `$PORT`.
  - **Frontend:** built with Node, then served by the unprivileged nginx image on port 8080. Every page path serves `index.html`; hashed assets are cached for a year, and a missing asset is a real 404 instead of the HTML page.
  - `docker compose up --build` runs the database, API and web app together. For development, `docker compose up -d db` still starts only PostgreSQL.
- **GitHub Actions** (`.github/workflows/ci.yml`), on every push and pull request, with four jobs:
  - **backend:** Ruff lint and format, migrations against the models (`alembic check`), and pytest against a PostgreSQL service.
  - **frontend:** ESLint, the TypeScript check, unit tests and the build.
  - **e2e:** the Playwright journeys, after the first two pass. The report is uploaded when something fails.
  - **docker:** builds both images, starts the whole app, checks the API, the demo data and a deep link, and confirms neither container runs as root.
- **Hosting:** `render.yaml` describes the API service for Render (free plan, Singapore, built from the Dockerfile, health check on `/health`, `JWT_SECRET` generated by Render). `frontend/vercel.json` adds the SPA rewrite and cache headers for Vercel, and the database is on Neon. `docs/DEPLOY.md` walks through all three in order.
- **Resumes moved into PostgreSQL** (migration 0004, which copies existing files in and can write them back out on downgrade). Render's free plan wipes the disk whenever the service sleeps, which would have broken every resume download on the demo within the hour. As a bonus, a resume and its application now save in one transaction, so the cleanup code for half-finished applies went away.
- **Small things for the live demo:**
  - Database URLs are accepted as hosts give them (`postgres://` or `postgresql://`).
  - A `%` in the URL no longer breaks Alembic.
  - A trailing slash on `VITE_API_URL` is ignored.
  - A "waking up the server" note appears when the API takes more than 4 seconds, as it does after the free plan's sleep.
- **Demo logins** for one candidate and one recruiter are in the README.
- **Tests:** backend 146, at 100% line and branch coverage; frontend unit 42; end-to-end 4.

**Decision: Neon for the database instead of Render PostgreSQL.** Render's free database expires after 30 days, and a portfolio link has to keep working for months. Neon's free plan has no time limit, and its compute sleeps when idle, which suits a demo.

**Problems and fixes**
- *Rate limits would have counted every visitor as the same person.* Behind Render's proxy, every request arrives from the proxy's address. Setting `FORWARDED_ALLOW_IPS='*'` makes uvicorn take the visitor's address from `X-Forwarded-For`. I checked it by running the container's start script with that setting: one address was blocked after 10 attempts, and a second address behind the same proxy was not.
- *The frontend image builds on Alpine (musl), and Vite, Tailwind and Lightning CSS use native binaries.* I checked that the lockfile lists their musl builds for both Intel and ARM machines, otherwise `npm ci` would fail inside the image.
- *I couldn't pull base images in my own environment.* So I checked each piece separately:
  - I ran the API's start script as an unprivileged user against a brand-new database (four migrations, demo data, a restart that left the data alone).
  - I did a clean install and build of the frontend from only the files the image copies, and served it with the real nginx config as a normal user.
  - I validated `docker compose config` and the workflow (with actionlint).
  - The CI `docker` job builds and runs the real images on every push.

## Week summary

In five days JobBridge grew from an empty repo to a deployed app:
- a FastAPI backend with **29 endpoints** and **4 migrations**
- a React frontend with **14 pages**
- **146 backend tests** at 100% coverage, **42 frontend unit tests** and **4 end-to-end tests**
- a CI pipeline, and Docker images for both sides

**What I'd do differently**
- **Write end-to-end tests from Day 3, not Day 4.** The first Playwright run found two session bugs that had been in the app since Day 3: a reload after sign-up signed you out, and a computer with a fast clock could never stay signed in. Unit tests can't see bugs like that; they only show up when a real browser goes through a whole journey.
- **Choose storage with the hosting in mind on Day 2.** Saving resumes to disk was fine locally, but the free host's disk doesn't survive a restart, so they had to move into the database on the last day. Asking "where will this run?" earlier would have saved a migration.
- **Set up CI on Day 1.** Lint and tests ran on every change because I ran them by hand, but a pipeline from the start would have made that automatic, and the Docker build would have been tested all week, not only at the end.
- **Mock up design directions before building the UI.** My first frontend followed a generic job-board template and I rebuilt it. Comparing five quick mockups first, as I ended up doing, costs an hour and saves a day.
