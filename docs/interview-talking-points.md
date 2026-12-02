# Interview talking points

Notes for presenting JobTrail. Rewrite them in your own words as you build; that's how they'll stick.

## The 60-second pitch

"While job hunting I was juggling several applications, each with different stacks and interview formats.
A spreadsheet told me *where* each one was, but not *what to study*. So I built JobTrail, a full-stack
tracker with Node/Express, Angular and MariaDB. The bit I'm proudest of is the Skill Radar: you paste a job
description, it detects the required skills, compares them with your own ratings, and ranks what to learn next
across all your applications. It's deployed on AWS with CI/CD from GitHub Actions."

## How it maps to the role

| JD item | Where to point in the code |
| --- | --- |
| Node.js + Express REST APIs | `backend/src/modules/*` layered routes → services → repositories; OpenAPI at `/api/docs` |
| Angular (latest) | Angular 22: signals, zoneless, lazy routes, functional interceptor & guards, CDK drag-drop |
| MariaDB + SQL | `docs/database.md`: joins, `GROUP BY` insights, transactions with `FOR UPDATE`, indexes |
| CSS framework, responsive | Tailwind v4; mobile board with horizontal snap scrolling |
| Debug & optimise performance | lazy loading (~85 kB initial), list queries skip `jd_text`, composite index, gzip + immutable caching |
| Code quality, reviews, unit tests | ESLint/Prettier, PR template checklist, 40 tests (93% backend line coverage), CI on every PR |
| TypeScript | Strict TS on both sides; zod-inferred types for API inputs |
| CI/CD, cloud, Linux servers | GitHub Actions → Docker → EC2 (Ubuntu, Nginx, Let's Encrypt, UFW, cron backups) |
| JWT / OAuth2 | Access + rotating refresh tokens; GitHub OAuth2 code flow (Phase 5) |
| Suggest improvements | `docs/decisions.md` trade-offs + roadmap (fractional ranking, LLM extractor, E2E) |

## Questions you'll likely get, and where your answer is

1. **"Walk me through what happens when I drag a card."** Optimistic update in `Board.drop` → `PATCH /move`
   → transaction: lock the row, close the gap, open the gap, update → rollback in the UI on error.
2. **"How do you prevent SQL injection?"** Placeholders always; `ORDER BY`/columns from whitelists; `LIKE` escaping.
3. **"Why not store the JWT in localStorage?"** XSS. Memory + httpOnly refresh cookie + rotation (ADR-003).
4. **"How does the refresh work if 5 requests fail at once?"** A single shared in-flight refresh (`shareReplay`).
5. **"How would you make the skill detection smarter?"** Optional LLM extractor, with the dictionary as fallback;
   measure precision and recall on real JDs. Mention the false-positive cases you already handle.
6. **"How would this scale to many users?"** Stateless API (scale horizontally behind a load balancer), connection
   pooling, read replicas for insights, cache the skill dictionary, fractional ranking for moves.
7. **"How do you test?"** Unit tests for pure logic, integration tests on a real DB (and why: ADR-006),
   interceptor tests with `HttpTestingController`, plus E2E planned with Playwright.
8. **"What was hard?"** Pick one honestly, for example overlapping matches in the extractor ("Tailwind CSS" vs "CSS",
   "Linux/Windows servers"), or getting cookie auth right with a dev proxy.

## Demo script (3 minutes)

1. Log in with the demo account → board.
2. Drag an application from Applied to Interview → reload → it's persisted.
3. "Add" → paste the actual JD of the company you're interviewing with → skills appear live → save.
4. Detail page → skill match → rate one skill → match % updates.
5. Skill Radar → "Focus next" → "this is literally how I prepared for this interview."
6. Open `/api/docs` and a test file, then CI on GitHub.
