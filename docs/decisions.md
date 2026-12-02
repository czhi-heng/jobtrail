# Design decisions (lightweight ADRs)

Short records of *why* things are the way they are. Add a new entry when you make a notable choice.

## ADR-001: Monorepo with separate `backend/` and `frontend/`
Two independent npm projects in one repo: one clone, one CI pipeline, atomic commits across API + UI,
but each app keeps its own dependencies and tooling (Angular CLI vs. plain tsc). No workspace tooling
needed at this size.

## ADR-002: Raw SQL with mysql2 instead of an ORM
The target role emphasises MariaDB and SQL. Raw SQL keeps queries visible and reviewable, makes
aggregations (Skill Radar, pipeline stats) natural, and avoids ORM magic. Risks (injection, boilerplate)
are handled with: placeholders everywhere, whitelists for identifiers, a thin `query/execute/withTransaction`
helper, and repositories as the only place SQL lives.

## ADR-003: Access token in memory + rotating refresh token in httpOnly cookie
Protects tokens from XSS (no localStorage) while keeping sessions alive across reloads. Refresh tokens are
random, stored as SHA-256 hashes, rotated on each use, and scoped to `/api/v1/auth` with `SameSite=Strict`.
Trade-off: every page load does one `/auth/refresh` call.

## ADR-004: Dictionary-based skill extraction (not an LLM)
Deterministic, free, fast (< 1 ms), works offline, and easy to test. Known limitation: it only finds skills
in the dictionary and can't infer synonyms it hasn't been told. Mitigations: aliases, case-sensitive aliases
for ambiguous words ("React", "Express", "REST"), longest-match-first overlap resolution. An optional LLM
extractor is on the roadmap as an *addition*, with the dictionary as fallback.

## ADR-005: Dense integer positions for board ordering
Simple reads (`ORDER BY position`) and easy reasoning; moves shift O(n) rows inside a transaction with a
row lock. Fine for personal boards; fractional ranking would be the next step at larger scale.

## ADR-006: Integration tests against a real MariaDB
Mocking the database would hide the bugs that matter most here (SQL syntax, constraints, transactions).
Tests run against a dedicated `jobtrail_test` database (Docker locally, a service container in CI).
Pure logic (extractor, gap score) gets fast unit tests.

## ADR-007: Angular 22 conventions — standalone, signals, zoneless
Follows the current Angular defaults: no NgModules, `inject()`, signal inputs/outputs, built-in control flow,
OnPush everywhere, zoneless change detection. Local page state in signals; no NgRx because there is no
shared, cross-page mutable state.

## ADR-008: Tailwind CSS v4 with a few component classes
Utility-first for speed and consistency, plus a handful of `@layer components` classes (`.btn-primary`,
`.card`, `.input`) so templates stay readable. Bootstrap would also fit the JD; Tailwind gives more control
over a distinctive look with a smaller CSS payload.

## ADR-009: Dashboard charts in plain HTML/CSS, no chart library
The dashboard has one column chart (12 weekly values) and a four-row funnel. Chart.js would add
~70 KB to a lazy chunk for that. The columns are flex children with a percentage height, and the funnel is
a list of meters. Each column is a focusable button with an `aria-label` and a hover/focus tooltip, and a
"Show as table" view lists the same numbers. If the dashboard grows (multi-series, zoom, time axes),
switching to a library would make sense then.

## ADR-010: GitHub OAuth by hand, without Passport
The Authorization Code flow is three HTTP calls plus a CSRF check, so it's written out in
`modules/auth/oauth/` instead of hidden behind a strategy library. The `state` lives in a signed,
httpOnly, 10-minute cookie with `SameSite=Lax`. Strict wouldn't work, because the browser arrives at the
callback from github.com. After GitHub, the session is the same as a password login: the callback sets the
usual rotating refresh cookie and redirects to the SPA, which restores the session with `/auth/refresh`.
GitHub never sees our tokens, and the SPA never sees GitHub's. Accounts are matched by GitHub's numeric
id. A new GitHub identity is linked to an existing user only if GitHub reports the same email as
*verified*; otherwise anyone could claim an account by adding its email to their GitHub profile.

## ADR-011: Write limits per user, in memory
Writes are limited per signed-in user (120 a minute by default), not per IP. Several people behind one
office or campus NAT shouldn't share a budget, and one account shouldn't get more by switching IPs.
Login and register keep their stricter per-IP limit because there is no user yet. The limiter
runs inside `requireAuth`, so a new route can't forget it, and reads are never limited. The counters
are in process memory, which is correct for the single API container this app runs. With several
instances it would need a shared store (Redis) to keep one budget per user. The public demo account is
one user, so all visitors share its budget; `WRITE_RATE_LIMIT_PER_MIN` can raise it if that ever bites.
The skill dictionary is the opposite case: it is the same for everyone and fixed between deploys, so
it is read once per process and served with a strong `ETag` and `max-age=3600`.

## ADR-012: Dark mode by remapping the palette, and a menu as the drag alternative
Templates already use colours by role (slate-50 page, white surface, slate-500 muted text, x-100 with
x-800 for chips). So dark mode redefines those Tailwind colour variables under `.dark` instead of
adding `dark:` to every element. Slate is inverted, white becomes the surface, light tints become deep
tints and their text becomes light. New screens get dark mode for free as long as they follow the same
roles. The few places where one step plays two roles (brand-600 is both a button fill and link text) use
explicit `dark:` variants, and white text on solid fills uses its own `on-brand` token. The choice is
saved in localStorage, otherwise the OS setting wins, and a tiny inline script in `index.html` applies
it before Angular boots so there's no white flash.
Drag and drop is mouse-first, so every board card also has a "Move to…" button built on CDK Menu. It
gives correct menu roles, arrow keys and Escape for free. After a move it announces the result through a
live region and puts focus back on the card's button in its new column.

## ADR-013: Live demo on Vercel + MariaDB Cloud, Docker kept for self-hosting
A portfolio demo needs to be up all the time and cost nothing, and nobody should have to maintain a
server for it. Vercel serves the Angular build and runs the unchanged Express app as one function
(`api/index.js`). MariaDB Cloud's free serverless tier keeps the database real MariaDB, which matters
because the dashboard uses `MEDIAN() OVER ()`, which MySQL-only hosts don't have. Things a server gave
for free had to move: migrations run in the production build, the nightly demo reset is a Vercel Cron
call to a secret-protected endpoint, and the pool is kept to a couple of connections because many
function instances can run at once. The trade-offs are cold starts after idle periods and a write limit
counted per instance. The Docker Compose setup and the EC2 guide still work unchanged for anyone
self-hosting it.
