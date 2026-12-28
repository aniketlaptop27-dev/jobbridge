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
