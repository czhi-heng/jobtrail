# JobTrail 🧭

**Track every job application — and find out exactly which skills are holding you back.**

[![CI](https://github.com/czhi-heng/jobtrail/actions/workflows/ci.yml/badge.svg)](https://github.com/czhi-heng/jobtrail/actions/workflows/ci.yml)
[![Coverage](https://img.shields.io/badge/backend_coverage-%E2%89%A580%25_lines-brightgreen)](backend/vitest.config.ts)
![Node](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![MariaDB](https://img.shields.io/badge/MariaDB-11-003545?logo=mariadb&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)

**Live demo:** _coming soon_ · demo login `demo@jobtrail.dev` / `demo1234` · **API docs:** `/api/docs`

> **Reviewing this project?** The [reviewer guide](docs/REVIEWING.md) has a 5-minute tour of the app,
> the files worth reading first, how it's tested and the trade-offs I made. To try it locally you only
> need Docker:
>
> ```bash
> git clone https://github.com/czhi-heng/jobtrail.git && cd jobtrail
> docker compose up -d --build && docker compose exec api node dist/db/seed.js
> ```
>
> Then open http://localhost:8080 and click **Try the demo account**.

![JobTrail in 40 seconds: demo login, dragging a card, skills detected while typing a job description, rating a skill, and the Skill Radar updating](docs/demo/jobtrail-demo.gif)

<sub>40 seconds, recorded from the real app (not a mock-up): log in with the demo account → drag a card → paste a job
description and watch the skills appear → rate MariaDB and see it go from Gap to Strong → turn the gaps into a
checklist → the Skill Radar re-ranks what to study next → dark mode. [Watch it as an MP4](docs/demo/jobtrail-demo.mp4).</sub>

## Why I built this

I was applying to several roles at once — each with a different stack, a different assessment
(HackerRank, live coding, system design…) and a different number of rounds. A spreadsheet told me
_where_ each application was, but not the thing I actually needed to know:

> **"Given the jobs I'm going for, what should I study next?"**

I kept re-reading job descriptions to figure that out. So I built a tracker that reads them for me.

## What makes it different: the JD Skill Radar

1. **Paste a job description** → JobTrail detects the skills it mentions (Angular, MariaDB, JWT, CI/CD…) as you type.
2. **Rate yourself once** (1–5) per skill.
3. **Per job:** see your skill match and the gaps for that role.
4. **Across all jobs:** a *gap score* = how often a skill is demanded × how unsure you are of it.
   The top three become your "Focus next" list.

| Skills detected while you paste a JD | Skill Radar across all applications |
| --- | --- |
| ![Add application](docs/screenshots/5-form.png) | ![Radar](docs/screenshots/4-radar.png) |

The extractor is a deliberately simple, dependency-free dictionary matcher (no paid AI API): it handles
symbols like `C#` / `.NET` / `CI/CD`, avoids false positives (`Java` ≠ `JavaScript`, "express your ideas" ≠ Express.js),
and resolves overlaps longest-match-first (`Tailwind CSS` is not double-counted as `CSS`). See
[`skill-extractor.ts`](backend/src/modules/skills/skill-extractor.ts) and its tests.

## Features

- 🗂️ **Kanban pipeline** — Wishlist → Applied → Assessment → Interview → Offer / Rejected, drag-and-drop with optimistic UI,
  plus a keyboard-friendly "Move to…" menu on every card
- 📅 **Interview timeline** per application, and a **prep checklist** that can be filled from your skill gaps
- 📊 **Dashboard** — applications per week, a stage funnel, response rate, median days to a first round, upcoming rounds
- 🔍 Search, filtering and pagination
- 🧠 **Live skill detection** while pasting a JD, skill match per job, Skill Radar with gap scores
- 🔐 JWT auth with **rotating refresh tokens** in httpOnly cookies, silent session restore, **Sign in with GitHub**
- 📱 Fully responsive (Tailwind CSS), dark mode, accessible labels and focus states
- 🛡️ Per-user write limits, request ids in every log line and error, cached skill dictionary (ETag)
- 📖 OpenAPI 3.1 spec + Swagger UI

### More screens

| Board (drag and drop, or the ⋯ menu) | One application: skill match, rounds, prep |
| --- | --- |
| ![Board](docs/screenshots/2-board.png) | ![Detail](docs/screenshots/3-detail.png) |

![Dashboard](docs/screenshots/7-dashboard.png)

| Dark mode | Mobile |
| --- | --- |
| ![Dark mode](docs/screenshots/8-dark.png) | <img src="docs/screenshots/6-mobile.png" alt="Board on a phone" width="260"> |

## Tech stack

| Layer | Choices |
| --- | --- |
| Frontend | Angular 22 (standalone, signals, zoneless, lazy routes), Angular CDK drag-drop, Tailwind CSS v4 |
| Backend | Node.js 22, Express 5, TypeScript (strict), zod, mysql2 (raw SQL), pino, helmet, rate limiting |
| Database | MariaDB 11 — hand-written SQL, migrations, foreign keys, composite indexes, transactions |
| Testing | Vitest + Supertest (integration tests on a real MariaDB), Angular unit tests (Vitest) |
| DevOps | Docker multi-stage builds, Docker Compose, Nginx, GitHub Actions CI/CD, AWS EC2 (Ubuntu) |

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>Angular SPA] -- HTTPS --> N[Nginx<br/>static files + /api proxy]
  N -- /api --> A[Express API<br/>routes → services → repositories]
  A -- mysql2 pool --> D[(MariaDB)]
```

More detail: [reviewer guide](docs/REVIEWING.md) · [architecture](docs/architecture.md) · [database & SQL](docs/database.md) ·
[deployment](docs/deployment.md) · [design decisions](docs/decisions.md)

## Run it locally

Requirements: Node 22+, Docker.

```bash
git clone https://github.com/czhi-heng/jobtrail.git && cd jobtrail
npm install                                   # git hooks: Prettier + ESLint on staged files
docker compose up -d db                       # MariaDB (creates jobtrail + jobtrail_test)

cd backend
cp .env.example .env
npm install
npm run db:migrate && npm run db:seed         # schema + demo account
npm run dev                                   # http://localhost:3000  (docs at /api/docs)

cd ../frontend
npm install
npm start                                     # http://localhost:4200
```

Port 3306 already taken by a local MySQL? Put `DB_HOST_PORT=3307` in a root `.env` file and set
`DB_PORT=3307` in `backend/.env` (for tests: `DB_PORT=3307 npm test`).

Or run the whole stack in containers: `docker compose up -d --build` → http://localhost:8080
(then `docker compose exec api node dist/db/seed.js` for the demo account).

### Tests

```bash
cd backend && npm test          # unit + integration (needs the db container)
cd backend && npm run test:coverage   # same, plus the coverage gate CI enforces (≥ 80% lines)
cd frontend && npx ng test --watch=false
```

End-to-end, with Playwright against the running stack (demo login → add an application → see the
detected skills → drag the card → rate a skill → the radar updates):

```bash
docker compose up -d --build && docker compose exec api node dist/db/seed.js
cd e2e && npm ci && npx playwright install chromium && npm test
# against `ng serve` instead: E2E_BASE_URL=http://localhost:4200 npm test
```

CI runs the same journey against `docker compose up` on every push.

## API overview

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/v1/auth/register` · `/login` · `/refresh` · `/logout` | Auth (refresh token in httpOnly cookie) |
| GET | `/api/v1/auth/me` | Current user |
| GET / POST | `/api/v1/applications` | List (filter, search, paginate) / create |
| GET / PATCH / DELETE | `/api/v1/applications/:id` | Read (with skill gap) / update / delete |
| PATCH | `/api/v1/applications/:id/move` | Drag-and-drop reorder (transactional) |
| GET | `/api/v1/applications/:id/skill-gap` | Required skills vs. my ratings |
| POST | `/api/v1/skills/extract` | Preview skills in a JD |
| GET / PUT | `/api/v1/me/skills` | My skill ratings |
| GET | `/api/v1/insights/skills` | Skill Radar (demand × confidence) |
| GET / POST | `/api/v1/applications/:id/rounds` | Interview rounds of one application |
| PATCH / DELETE | `/api/v1/rounds/:roundId` | Update / delete a round |
| GET / POST | `/api/v1/applications/:id/prep-items` | Prep checklist / add an item |
| POST | `/api/v1/applications/:id/prep-items/from-gaps` | Add a "revise X" item for each skill gap |
| PATCH / DELETE | `/api/v1/prep-items/:itemId` · POST `…/toggle` | Edit, delete, tick off |
| GET | `/api/v1/insights/pipeline` · `/insights/upcoming` | Dashboard numbers and the rounds coming up |
| GET | `/api/v1/auth/providers` · `/auth/github` | Which sign-in options are on · GitHub OAuth |

<!--
## What I learned

_I'm writing this as I build. Topics so far:_

- **Angular signals & zoneless change detection** — …
- **Ordering items in SQL** (dense positions + transactions + `SELECT … FOR UPDATE`) — …
- **Refresh-token rotation** and why the access token lives in memory, not localStorage — …
- **Writing a text matcher** that handles symbols and overlapping matches — …
-->

## Roadmap

Next: deploying to EC2 with HTTPS, nightly demo resets and backups (scripts are in [`ops/`](ops)),
Lighthouse checks on the live site. Ideas after that: an optional LLM-based skill extractor
compared against the dictionary, email reminders before rounds, CSV import/export. Full plan in
[TASKS.md](TASKS.md).

## License

MIT
