# A guide for reviewers

Thanks for taking the time to look at JobTrail. This page is for interviewers and engineers who want
to try the app, understand what it does, and know where to look in the code without reading all of it.
Pick whichever part fits the time you have.

- [The project in 30 seconds](#the-project-in-30-seconds)
- [Watch it first (40 seconds)](#watch-it-first-40-seconds)
- [Try it (about 3 minutes to set up)](#try-it)
- [A 5-minute tour of the app](#a-5-minute-tour)
- [Where to look in the code](#where-to-look-in-the-code)
- [How it is tested](#how-it-is-tested)
- [Trade-offs and known limits](#trade-offs-and-known-limits)
- [If something doesn't work](#if-something-doesnt-work)

## The project in 30 seconds

JobTrail is a job-application tracker I built while job hunting. Besides a Kanban board of applications,
it reads each job description, picks out the skills it asks for, and compares them with how confident
I am in each one. Across all my applications it ranks what I should study next. I call that the
**Skill Radar**.

It is a full-stack TypeScript app: **Angular 22** on the front end, **Node.js 22 + Express 5** for the
API, and **MariaDB 11** with hand-written SQL (no ORM, on purpose). It runs in Docker and has CI on
GitHub Actions with unit, integration and end-to-end tests.

## Watch it first (40 seconds)

![JobTrail demo](demo/jobtrail-demo.gif)

The same journey as the tour below, recorded from the real app ([MP4 version](demo/jobtrail-demo.mp4)).

## Try it

### Option A: the live demo

_Coming soon._ Once it's deployed, the link will be at the top of the [README](../README.md). Use
**Try the demo account** on the login page, or sign in with `demo@jobtrail.dev` / `demo1234`. The demo
data is reset every night, so feel free to change anything.

### Option B: run it on your machine

All you need is Docker (and Git). Everything else runs in containers.

```bash
git clone https://github.com/czhi-heng/jobtrail.git
cd jobtrail
docker compose up -d --build                      # MariaDB + API + web, first build takes a few minutes
docker compose exec api node dist/db/seed.js      # creates the demo account and sample data
```

Then open **http://localhost:8080** and click **Try the demo account**.

- API documentation (Swagger UI): http://localhost:8080/api/docs
- Health check: http://localhost:8080/api/health
- To stop and remove everything: `docker compose down -v`

If you'd rather run the API and the Angular dev server directly (for example to step through code),
the "Run it locally" section of the [README](../README.md#run-it-locally) has the steps.

## A 5-minute tour

The demo account comes with five applications at different stages, a few interview rounds and some
skills already rated, so every screen has something on it.

1. **Dashboard** (the first page). Applications sent per week, a funnel of how far they got, response
   rate, the median days from applying to a first interview, and the rounds coming up this week. Try
   the dark-mode toggle (☾) in the header.
2. **Board.** Drag a card to another column and reload the page: the move is saved. Each card also has
   a **⋯** menu that moves it without dragging. You can tab to it and use the arrow keys.
3. **Add an application** (**+ Add**). Paste any real job description into the "Job description" box.
   The detected skills appear as you type, before you save. Some cases worth trying:
   - "Java" and "JavaScript" are told apart.
   - "C#", ".NET" and "CI/CD" are recognised even though they contain symbols.
   - "Tailwind CSS" counts once, not as both Tailwind and CSS.
   - "express your ideas" is not mistaken for Express.js.
4. **Application detail** (click a card). Shows the skill match for that job: rate a skill with the 1–5
   control and the match updates straight away. Below it are the **interview rounds** timeline and a
   **prep checklist**. "Add my gaps to the checklist" turns weak skills into study items, and clicking it
   twice doesn't create duplicates.
5. **Skill Radar.** Every skill your applications ask for, how often it's asked for, and your
   confidence. The "gap score" is demand × lack of confidence, and the top three become **Focus next**.

## Where to look in the code

If you only have time for a few files, these say the most about how I work:

| What | Where | Why it's interesting |
| --- | --- | --- |
| Skill extractor | [`skill-extractor.ts`](../backend/src/modules/skills/skill-extractor.ts) and [its tests](../backend/tests/unit/skill-extractor.test.ts) | A small text matcher with no dependencies that handles symbols, ambiguous words and overlapping matches |
| Drag-and-drop on the server | `move()` in [`applications.service.ts`](../backend/src/modules/applications/applications.service.ts) | Reordering inside a transaction with `SELECT … FOR UPDATE`, so positions stay consistent |
| Drag-and-drop in the UI | [`board.ts`](../frontend/src/app/features/board/board.ts) | Optimistic update with rollback if the save fails, plus the keyboard "Move to…" menu |
| SQL for the insights | [`insights.repository.ts`](../backend/src/modules/insights/insights.repository.ts) | Recursive CTE, `MEDIAN() OVER ()`, conditional aggregation. Explained in [database.md](database.md) |
| Auth | [`auth.service.ts`](../backend/src/modules/auth/auth.service.ts), [`auth.interceptor.ts`](../frontend/src/app/core/auth/auth.interceptor.ts) | Short-lived access token in memory, rotating refresh token in an httpOnly cookie, silent refresh on 401 |
| GitHub sign-in | [`modules/auth/oauth/`](../backend/src/modules/auth/oauth) | The OAuth 2.0 authorization code flow written out by hand, with the `state` check against CSRF |
| Code layout | [`backend/src/modules/`](../backend/src/modules) | Each feature is routes → service → repository: HTTP, business rules and SQL kept apart |

Every endpoint scopes its queries to the signed-in user and returns 404 (not 403) for someone else's
data, so IDs can't be probed. User input never reaches SQL except through placeholders.

The background docs go deeper. Each one stands on its own:

- [architecture.md](architecture.md): request flow, auth sequence diagrams
- [database.md](database.md): schema, why each index exists, and `EXPLAIN` results on 12,000 rows
- [decisions.md](decisions.md): short records of design decisions and what I traded off
- [deployment.md](deployment.md): how it is deployed to AWS EC2, backups and restores

## How it is tested

| Layer | What | Run with |
| --- | --- | --- |
| Backend | Unit tests for pure logic, and integration tests that call every endpoint against a real MariaDB (happy path, validation, auth, and users not seeing each other's data) | `cd backend && npm test` |
| Frontend | Component and service tests with Vitest | `cd frontend && npx ng test --watch=false` |
| End to end | Playwright runs the main journey in a real browser: log in, add a job, see the detected skills, drag the card, rate a skill, watch the gap close | `cd e2e && npm test` (with the Docker stack running) |

CI runs all of it on every push, including the end-to-end test against `docker compose up`. It also
fails the build if backend line coverage drops below 80% (it is around 97%).

## Trade-offs and known limits

These are things I chose deliberately or would change with more time:

- **The skill detector is a dictionary, not AI.** It is predictable, free and fast, and its edge cases
  are tested. The other side is that it only finds skills in its list (about 50). An LLM-based
  extractor that falls back to the dictionary is the next thing I'd try, measured against real job
  descriptions.
- **Raw SQL instead of an ORM.** I wanted the SQL to be visible and reviewable. The cost is more
  mapping code between snake_case rows and camelCase JSON.
- **Card positions are dense integers.** Moving a card shifts its neighbours in one transaction. That's
  simple and correct at this scale; with very large boards I'd switch to fractional ranking.
- **Rate limits are kept in memory.** That fits the single API container this app runs. Several API
  instances would need a shared store such as Redis.
- **No status history.** The funnel works out how far an application got from its current status and
  its interview rounds, so the history of moves isn't stored.

## If something doesn't work

- **Port 3306 is already in use** (a local MySQL, for example): create a `.env` file in the project root
  containing `DB_HOST_PORT=3307` and run `docker compose up -d --build` again.
- **Port 8080 is already in use:** add `WEB_PORT=8081` to the same `.env` file and open that port instead.
- **"Invalid email or password" for the demo account:** the seed step was skipped. Run
  `docker compose exec api node dist/db/seed.js`.
- **The board looks empty after a while:** someone may have deleted the sample data. Running the seed
  command again restores it.

Questions or feedback are very welcome: open an issue on the repository or contact me directly.
