# Database & SQL

MariaDB 11, InnoDB, `utf8mb4`. Accessed with `mysql2/promise` and **hand-written, parameterised SQL**
(no ORM — see [decisions](decisions.md#adr-002-raw-sql-with-mysql2-instead-of-an-orm)).

## Schema

```mermaid
erDiagram
  users ||--o{ refresh_tokens : has
  users ||--o{ oauth_accounts : "signs in with"
  users ||--o{ applications : owns
  users ||--o{ user_skills : rates
  applications ||--o{ application_skills : requires
  skills ||--o{ application_skills : "detected in"
  skills ||--o{ user_skills : "rated as"
  applications ||--o{ interview_rounds : "has rounds"
  applications ||--o{ prep_items : "prep checklist"
  interview_rounds |o--o{ prep_items : "for round"
  skills |o--o{ prep_items : "closes gap"

  users {
    int id PK
    varchar email UK
    varchar name
    varchar password_hash "NULL for OAuth-only"
  }
  oauth_accounts {
    int id PK
    int user_id FK
    varchar provider "github"
    varchar provider_user_id "UK with provider"
  }
  refresh_tokens {
    int id PK
    int user_id FK
    char token_hash UK "sha256"
    datetime expires_at
    datetime revoked_at
  }
  applications {
    int id PK
    int user_id FK
    varchar company
    varchar role_title
    enum status
    int position "order within column"
    mediumtext jd_text
    date applied_at
  }
  skills {
    int id PK
    varchar slug UK
    varchar name
    enum category
  }
  application_skills {
    int application_id PK,FK
    int skill_id PK,FK
    smallint mentions
  }
  user_skills {
    int user_id PK,FK
    int skill_id PK,FK
    tinyint rating "CHECK 1..5"
  }
  interview_rounds {
    int id PK
    int application_id FK
    enum round_type
    varchar title
    datetime scheduled_at "UTC, nullable"
    enum outcome "pending/passed/failed/cancelled"
  }
  prep_items {
    int id PK
    int application_id FK
    int round_id FK "nullable, SET NULL"
    int skill_id FK "nullable, SET NULL"
    varchar text
    boolean done
    int position
  }
```

Migrations live in `backend/src/db/migrations/` and are applied in filename order by
`npm run db:migrate`, which records them in `schema_migrations` and then upserts the skill dictionary.

## Indexes and why they exist

| Index                                                | Serves                                                                                                                                             |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `applications (user_id, status, position)`           | The board query: "my applications grouped by status in order" — also used by position shifts during drag-and-drop                                  |
| `application_skills` PK `(application_id, skill_id)` | Skill gap for one job; prevents duplicates                                                                                                         |
| `application_skills (skill_id)`                      | Insights aggregation joins from the skill side                                                                                                     |
| `user_skills` PK `(user_id, skill_id)`               | Upsert of ratings and the LEFT JOIN in gap/insight queries                                                                                         |
| `refresh_tokens (token_hash)` unique                 | O(1) token lookup on refresh                                                                                                                       |
| `oauth_accounts (provider, provider_user_id)` unique | OAuth callback: find the user for a GitHub id. Also stops one GitHub account from being linked to two users                                        |
| `oauth_accounts (user_id, provider)` unique          | At most one GitHub link per user                                                                                                                   |
| `interview_rounds (application_id, scheduled_at)`    | The timeline on the detail page (one application's rounds by date) and joining rounds to applications by date window for the upcoming list         |
| `applications (user_id, applied_at)`                 | Applications per week on the dashboard: a range scan on `applied_at` for one user                                                                  |
| `prep_items (application_id, position)`              | The checklist on the detail page, already in display order                                                                                         |
| `prep_items (application_id, skill_id)` unique       | "Add my gaps" uses `INSERT IGNORE`, so clicking it twice can't create duplicates. Hand-written items have `skill_id NULL`, and NULLs don't collide |

## Interesting queries

### Skill Radar — demand vs. confidence (`skills.repository.ts → insights`)

```sql
SELECT s.id, s.name, s.category,
       COUNT(DISTINCT a.id) AS demand,
       us.rating
FROM applications a
JOIN application_skills aps ON aps.application_id = a.id
JOIN skills s               ON s.id = aps.skill_id
LEFT JOIN user_skills us    ON us.skill_id = s.id AND us.user_id = a.user_id
WHERE a.user_id = :userId AND a.status <> 'rejected'
GROUP BY s.id, s.name, s.category, us.rating
ORDER BY demand DESC;
```

`LEFT JOIN` keeps skills I haven't rated (rating `NULL` → treated as 0 confidence). The service then
computes `demandPct` and `gapScore = demandPct × (1 − rating / 5)`.

### Drag-and-drop reordering (`applications.service.ts → move`)

Positions are kept dense (`0..n-1`) per `(user, status)` column. Inside one transaction:

```sql
SELECT * FROM applications WHERE id = :id AND user_id = :userId FOR UPDATE;      -- lock the card
UPDATE applications SET position = position - 1                                  -- close gap in source
 WHERE user_id = :userId AND status = :from AND position >= :oldPos + 1 AND id <> :id;
UPDATE applications SET position = position + 1                                  -- open gap in target
 WHERE user_id = :userId AND status = :to   AND position >= :newPos   AND id <> :id;
UPDATE applications SET status = :to, position = :newPos WHERE id = :id;
```

Trade-off: a move touches O(n) rows in the column. For a personal board (tens of cards) that is
negligible and keeps reads simple (`ORDER BY position`). At scale I'd switch to fractional/lexicographic
ranks so a move updates one row.

### Dashboard pipeline (`insights.repository.ts`)

All four numbers come from SQL; the service only renames columns and works out percentages.

**Applications per ISO week, zero-filled.** A recursive CTE produces the Monday of each of the last
12 weeks, and a `LEFT JOIN` counts applications in each week, so a week with no applications still
appears as 0:

```sql
WITH RECURSIVE week_list AS (
  SELECT CURDATE() - INTERVAL WEEKDAY(CURDATE()) DAY AS week_start, 1 AS n
  UNION ALL
  SELECT week_start - INTERVAL 7 DAY, n + 1 FROM week_list WHERE n < 12
)
SELECT w.week_start, YEARWEEK(w.week_start, 3) AS year_week, COUNT(a.id) AS applications
FROM week_list w
LEFT JOIN applications a
       ON a.user_id = :userId
      AND a.applied_at >= w.week_start
      AND a.applied_at <  w.week_start + INTERVAL 7 DAY
GROUP BY w.week_start;
```

`YEARWEEK(…, 3)` (ISO weeks, Monday start) is only used for the label. The join compares
`applied_at` with a date range instead of `YEARWEEK(a.applied_at) = …`. Wrapping the column in a
function would stop MariaDB from using the `(user_id, applied_at)` index.

**Funnel without a status history.** Only the current status is stored, so a rejected application
would otherwise drop out of every stage. A stage counts as reached if the status is at or past it,
_or_ a round shows it happened: an online assessment means the assessment stage, and any other
round type except `other` means the interview stage. The derived table finds that per application
with `MAX(condition)`, and the outer query uses conditional sums such as
`SUM(reached_applied AND (status IN ('interview','offer') OR has_interview))`. The response rate
counts every applied application whose status moved past `applied`, rejections included.

**Median days to first round** uses MariaDB's `MEDIAN()` window function over a per-application
`DATEDIFF(MIN(r.scheduled_at), a.applied_at)`:

```sql
SELECT DISTINCT MEDIAN(days) OVER () AS median, COUNT(*) OVER () AS sample
FROM (SELECT DATEDIFF(MIN(r.scheduled_at), a.applied_at) AS days
      FROM applications a JOIN interview_rounds r ON r.application_id = a.id
      WHERE a.user_id = :userId AND a.applied_at IS NOT NULL AND r.scheduled_at IS NOT NULL
      GROUP BY a.id, a.applied_at
      HAVING days >= 0) first_rounds;
```

### Safe dynamic SQL

- Filters are added as `AND` clauses with named placeholders; `LIKE` input has `%`/`_` escaped.
- `ORDER BY` comes from a whitelist (`SORT_SQL`), and update columns from `COLUMN_MAP` — user input never
  becomes an identifier.

## EXPLAIN log

_(Phase 8.1 — paste `EXPLAIN` output for the board, insights and pipeline queries here, with notes.)_
