# Architecture

## Overview

```mermaid
flowchart LR
  subgraph Client
    SPA[Angular 22 SPA<br/>signals · lazy routes · interceptor]
  end
  subgraph Server["EC2 (Ubuntu) — Docker Compose"]
    NG[Nginx<br/>HTTPS · gzip · cache headers<br/>SPA fallback · /api proxy]
    API[Express 5 API<br/>Node.js 22 · TypeScript]
    DB[(MariaDB 11)]
  end
  SPA -->|HTTPS| NG
  NG -->|/api/*| API
  API -->|mysql2 pool| DB
```

The SPA and the API are served from the **same origin** (Nginx proxies `/api`). That keeps the
refresh-token cookie `SameSite=Strict` and avoids CORS in production.

## Backend layers

```
request → pino-http             X-Request-Id: reuse a plain incoming one (Nginx sets it) or make a UUID
        → helmet/cors/compression/json → route
        → validate(zod)          rejects bad input with 400 + field errors
        → requireAuth            verifies JWT, sets res.locals.userId
        → service                business rules, transactions, snake_case → camelCase DTOs
        → repository             parameterised SQL only
        → errorHandler           AppError → { error: { code, message, details, requestId } }, else 500 (logged)
```

Every log line has `reqId`, every response has an `X-Request-Id` header, and every error body has the
same `requestId`. For a 500 the UI shows it as "(ref …)", so a user's bug report leads straight to
the matching log lines.

Each feature lives in `src/modules/<feature>/` with `*.routes.ts`, `*.service.ts`, `*.repository.ts`,
`*.schemas.ts`. `createApp()` is separate from `server.ts` so tests can mount the app without opening a port.

## Auth flow

```mermaid
sequenceDiagram
  participant SPA
  participant API
  participant DB
  SPA->>API: POST /auth/login {email, password}
  API->>DB: SELECT user; bcrypt.compare
  API->>DB: INSERT refresh_tokens (sha256 hash)
  API-->>SPA: 200 {user, accessToken} + Set-Cookie jt_refresh (httpOnly, path=/api/v1/auth)
  Note over SPA: access token kept in memory only
  SPA->>API: GET /applications (Authorization: Bearer …)
  API-->>SPA: 401 (token expired after 15 min)
  SPA->>API: POST /auth/refresh (cookie sent automatically)
  API->>DB: find active token → revoke it → insert new one (rotation)
  API-->>SPA: 200 {accessToken} + new cookie
  SPA->>API: retry GET /applications
```

- **Why not localStorage?** Anything in localStorage is readable by injected scripts (XSS). The access
  token lives in memory; the long-lived refresh token is httpOnly so JavaScript can't read it.
- **Rotation:** each refresh revokes the old token, so a stolen refresh token works at most once.
- **Session restore:** on startup `provideAppInitializer` calls `/auth/refresh`; if the cookie is valid the
  user lands straight on their board.
- Concurrent 401s share a single in-flight refresh (`shareReplay`) in `AuthService.refresh()`.

### Sign in with GitHub (OAuth 2.0 Authorization Code flow)

Written by hand in `backend/src/modules/auth/oauth/` (no Passport), so every step is visible:

```mermaid
sequenceDiagram
  participant B as Browser
  participant SPA
  participant API
  participant GH as GitHub
  participant DB
  SPA->>B: "Continue with GitHub" is a plain link
  B->>API: GET /auth/github
  API-->>B: 302 to github.com/login/oauth/authorize?client_id&redirect_uri&scope&state<br/>+ Set-Cookie jt_oauth_state=state (signed, httpOnly, SameSite=Lax, 10 min)
  B->>GH: authorize page, user clicks "Authorize"
  GH-->>B: 302 to /api/v1/auth/github/callback?code&state
  B->>API: GET /auth/github/callback?code&state (+ jt_oauth_state cookie)
  Note over API: state must equal the signed cookie (CSRF check), cookie cleared
  API->>GH: POST /login/oauth/access_token {client_id, client_secret, code}
  GH-->>API: {access_token}
  API->>GH: GET /user, GET /user/emails (Bearer token)
  GH-->>API: id, login, name, primary verified email
  API->>DB: oauth_accounts by (github, id)?<br/>else user by verified email? else create user<br/>then INSERT oauth_accounts
  API->>DB: INSERT refresh_tokens (same as password login)
  API-->>B: 302 to APP_URL/dashboard + Set-Cookie jt_refresh
  B->>SPA: load /dashboard
  SPA->>API: POST /auth/refresh (session restore, as on any reload)
  API-->>SPA: {user, accessToken}
```

- The GitHub access token is used once on the server and thrown away. The SPA only ever holds
  JobTrail's own short-lived access token.
- Failures (cancelled, bad state, refused code, no verified email) redirect to
  `/login?oauthError=<reason>` and the login page shows a matching message.
- Local setup: create an OAuth App at github.com/settings/developers with callback
  `http://localhost:4200/api/v1/auth/github/callback` (the dev server proxies `/api`), then set
  `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `backend/.env`. Without them the button is hidden.

## Skill Radar pipeline

```mermaid
flowchart LR
  JD[Job description text] --> EX[extractSkills<br/>pure function]
  EX -->|slug, mentions| AS[(application_skills)]
  US[(user_skills<br/>ratings 1–5)] --> Q
  AS --> Q[Insights SQL<br/>JOIN + GROUP BY]
  Q --> GS["gapScore = demand% × (1 − rating/5)"]
  GS --> UI[Focus next + table]
```

The extractor runs on create/update (inside the same transaction) and for the live preview endpoint.
Being a pure function with no I/O makes it trivially unit-testable.

## Frontend

- `core/` — models, `AuthService` (signals), functional interceptor and guards, typed API services.
- `features/` — one lazy-loaded standalone component per page (initial bundle ≈ 85 kB gzipped).
- `shared/` — `RatingInput` (signal inputs/outputs) and status/colour metadata.
- State is plain signals in each page; there is no global store because pages don't share mutable state.
  Quick actions (drag-and-drop, ratings) are optimistic with rollback on error.
