# TASKS.md — build plan

Work top to bottom, **one task per commit** (or per PR for bigger ones). Tick boxes as you go.
Each task lists what "done" means. Plan first, then implement with tests, run all checks, and tick the box.

---

## ✅ Phase 0 — Foundation (already built)

- [x] Express 5 + TypeScript API with layered modules, zod validation, consistent errors
- [x] MariaDB schema + migration runner (users, refresh_tokens, applications, skills, application_skills, user_skills)
- [x] JWT auth with rotating, hashed refresh tokens in httpOnly cookies
- [x] Applications CRUD, search, filter, pagination, drag-and-drop ordering (transactional)
- [x] JD Skill Radar: skill extractor, per-job skill gap, cross-application insights + gap score
- [x] Angular 22 app: login/register, Kanban board (CDK drag-drop), add/edit form with live skill preview,
      detail page with skill match, Skill Radar page, responsive layout (Tailwind v4)
- [x] 30 backend tests (unit + integration on real MariaDB), 10 frontend tests
- [x] Dockerfiles, docker-compose, GitHub Actions CI, OpenAPI/Swagger docs, demo seed

## Phase 1 — Get it on GitHub (do this first, by hand)

- [x] **1.1 First push.** `git init`, commit, create a public GitHub repo `jobtrail`, push.
      Update `YOUR NAME` in `LICENSE` and the GitHub links in `README.md`.
      Done: CI badge in README is green.
- [x] **1.2 Husky + lint-staged.** Root `package.json` with Husky pre-commit running Prettier + ESLint on
      staged files in both apps. Done: a badly formatted commit is auto-fixed or blocked.
- [ ] **1.3 Branch protection.** Protect `main`: require PR + passing CI. From now on use
      `feat/<task>` branches and PRs (use the PR template — it is your "code review" evidence).

## Phase 2 — Interview rounds (the timeline of each application)

- [x] **2.1 Migration `003_interview_rounds.sql`.** Table `interview_rounds` (id, application_id FK cascade,
      round_type ENUM('recruiter_call','online_assessment','technical','live_coding','system_design','behavioural','final','other'),
      title, scheduled_at DATETIME NULL, duration_min, outcome ENUM('pending','passed','failed','cancelled') default 'pending',
      notes TEXT, created_at, updated_at). Index `(application_id, scheduled_at)`.
- [x] **2.2 API.** `GET/POST /applications/:id/rounds`, `PATCH/DELETE /rounds/:roundId`.
      Ownership enforced via JOIN to applications.user_id. Zod schemas, OpenAPI, integration tests
      (incl. other-user isolation).
- [x] **2.3 UI.** Timeline section on the application detail page: list rounds by date, add/edit inline
      form, outcome badge. Mobile friendly.
- [x] **2.4 Auto-stage suggestion.** When a round is added to an `applied` application, offer a one-click
      "Move to Interview/Assessment" (based on round_type). Small but thoughtful UX.

## Phase 3 — Prep checklist (turn gaps into action)

- [x] **3.1 Migration `004_prep_items.sql`.** `prep_items` (id, application_id, round_id NULL, skill_id NULL,
      text, done BOOLEAN, position, created_at).
- [x] **3.2 API.** CRUD + `PATCH /prep-items/:id/toggle`. `POST /applications/:id/prep-items/from-gaps`
      creates one item per skill with status `gap`/`unrated` ("Revise Angular signals" style text), skipping
      duplicates. Tests.
- [x] **3.3 UI.** Checklist card on the detail page with progress bar, add/remove/toggle,
      and a **"Add my gaps to checklist"** button on the skill-match card.

## Phase 4 — Dashboard & "This week"

- [x] **4.1 Stats API** `GET /insights/pipeline` — all computed in SQL (show off aggregation):
      counts per status; applications per ISO week (last 12 weeks, `YEARWEEK`); funnel conversion
      (applied → assessment → interview → offer); response rate (% of applied that moved past `applied`);
      median days from applied → first round. Add any indexes needed and explain them in `docs/database.md`.
- [x] **4.2 Upcoming API** `GET /insights/upcoming?days=7` — rounds scheduled in the window, joined with company/role.
- [x] **4.3 Dashboard page** `/dashboard` (make it the default route): KPI tiles, weekly bar chart,
      funnel, upcoming list. Use a light chart lib (e.g. `ng2-charts`/Chart.js) or pure CSS bars. Lazy-loaded.

## Phase 5 — OAuth2 login

- [x] **5.1 Migration** `oauth_accounts` (user_id, provider, provider_user_id, unique(provider, provider_user_id)).
- [x] **5.2 GitHub OAuth2 (Authorization Code flow)** without Passport, to show you understand it:
      `/auth/github` → redirect with `state` (stored in a short-lived signed cookie) → `/auth/github/callback`
      exchanges code, fetches profile/email, links or creates user, issues the same JWT + refresh cookie,
      redirects to the SPA. Tests mock the GitHub HTTP calls.
- [ ] **5.3 UI** "Continue with GitHub" button on login/register. Document the flow with a sequence diagram
      in `docs/architecture.md`. (Optional: Google too.)

## Phase 6 — Quality & testing depth

- [ ] **6.1 Frontend component tests** for Board (grouping, optimistic move + rollback), ApplicationForm
      (validation, edit mode patching), SkillRadar (rating rollback).
- [ ] **6.2 E2E with Playwright** (`/e2e`): login with demo → add application with JD → see detected skills →
      drag card → rate a skill → radar updates. Run in CI against `docker compose up`.
- [ ] **6.3 Coverage gate**: backend ≥ 80% lines in CI (vitest thresholds); add badge.
- [ ] **6.4 Structured request IDs**: add `X-Request-Id` (generate if missing), include in pino logs and error responses.

## Phase 7 — Deploy it for real (see docs/deployment.md)

- [ ] **7.1** EC2 (t3.micro/t4g.small, Ubuntu 24.04), Docker, Nginx reverse proxy, domain, Let's Encrypt HTTPS.
- [ ] **7.2** Enable the `deploy` job in CI (repo secrets + `DEPLOY_ENABLED=true`). Push to main → live.
- [ ] **7.3** Nightly demo reset: cron on the server runs `docker compose exec api node dist/db/seed.js`.
- [ ] **7.4** Daily MariaDB backup (`mariadb-dump` → gzip → S3 or local rotation). Document restore steps.
- [ ] **7.5** README: live link, demo credentials, a GIF of drag-and-drop + skill detection.

## Phase 8 — Performance & polish

- [ ] **8.1** Run `EXPLAIN` on the board, insights and pipeline queries; record results + any index changes in `docs/database.md`.
- [ ] **8.2** Lighthouse on the deployed app (target ≥ 90 performance & accessibility); fix findings; note scores in README.
- [ ] **8.3** Per-user rate limit on write endpoints; `ETag`/`Cache-Control` on `GET /skills` (static dictionary).
- [ ] **8.4** Dark mode (Tailwind `dark:` + toggle stored in localStorage) and an a11y pass (keyboard drag alternative:
      "Move to…" menu on each card).
- [ ] **8.5** Write the "What I learned" section of the README in your own words.

## Stretch ideas (pick what excites you — great for "suggest improvements" interview questions)

- [ ] Optional LLM-powered extractor (behind a feature flag) to catch skills the dictionary misses, with the
      dictionary as a fallback — compare precision on 10 real JDs and write it up.
- [ ] Email reminders the day before a scheduled round (node-cron + Nodemailer / AWS SES).
- [ ] CSV import/export of applications.
- [ ] Browser extension: "Save this job to JobTrail" from LinkedIn/MyCareersFuture pages.
- [ ] Ghosting detector: highlight applications with no update in 14+ days.
