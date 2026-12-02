/**
 * EXPLAIN the hot queries against a realistic amount of data:  npm run db:explain
 *
 * EXPLAIN on the five seeded applications says nothing (MariaDB will happily scan five rows), so
 * this loads 300 users × 40 applications with skills and rounds using MariaDB's sequence engine
 * (seq_1_to_N), runs the real repository functions with the SQL captured, prints EXPLAIN for each
 * statement and removes the synthetic users again. Results are recorded in docs/database.md.
 */
import { insightsRepository } from '../modules/insights/insights.repository';
import { applicationsRepository } from '../modules/applications/applications.repository';
import { skillsRepository } from '../modules/skills/skills.repository';
import { pool } from './pool';

const USERS = 300;
const APPS_PER_USER = 40;
const BENCH = "email LIKE 'bench%@explain.local'";

interface Captured {
  sql: string;
  params: unknown;
}

async function loadData() {
  await pool.query(
    `INSERT INTO users (email, name) SELECT CONCAT('bench', seq, '@explain.local'), 'Bench' FROM seq_1_to_${USERS}`,
  );
  await pool.query(
    `INSERT INTO applications (user_id, company, role_title, status, position, applied_at)
     SELECT u.id, CONCAT('Company ', s.seq), 'Software Engineer',
            ELT(1 + s.seq % 6, 'wishlist', 'applied', 'assessment', 'interview', 'offer', 'rejected'),
            s.seq,
            IF(s.seq % 6 = 0, NULL, CURDATE() - INTERVAL (s.seq * 9) % 365 DAY)
     FROM users u JOIN seq_1_to_${APPS_PER_USER} s
     WHERE u.${BENCH}`,
  );
  // About one in nine dictionary skills per job description.
  await pool.query(
    `INSERT INTO application_skills (application_id, skill_id, mentions)
     SELECT a.id, sk.id, 1
     FROM applications a JOIN users u ON u.id = a.user_id AND u.${BENCH}
     JOIN skills sk ON (a.id + sk.id) % 9 = 0`,
  );
  // Two rounds for every application past "applied", spread from a month ago to a month ahead.
  await pool.query(
    `INSERT INTO interview_rounds (application_id, round_type, title, scheduled_at, outcome)
     SELECT a.id, ELT(1 + (a.id + s.seq) % 3, 'recruiter_call', 'online_assessment', 'technical'),
            'Round', UTC_TIMESTAMP() + INTERVAL CAST((a.id * 7 + s.seq * 3) % 60 AS SIGNED) - 30 DAY, 'pending'
     FROM applications a JOIN users u ON u.id = a.user_id AND u.${BENCH}
     JOIN seq_1_to_2 s
     WHERE a.status IN ('assessment', 'interview', 'offer', 'rejected')`,
  );
  await pool.query(
    `INSERT INTO user_skills (user_id, skill_id, rating)
     SELECT u.id, sk.id, 1 + sk.id % 5 FROM users u JOIN skills sk ON sk.id % 3 = 0 WHERE u.${BENCH}`,
  );
  for (const t of [
    'users',
    'applications',
    'application_skills',
    'interview_rounds',
    'user_skills',
    'skills',
  ]) {
    await pool.query(`ANALYZE TABLE ${t}`);
  }
}

/** Run fn and return every statement it sent through pool.query. */
async function capture(fn: () => Promise<unknown>): Promise<Captured[]> {
  const captured: Captured[] = [];
  const original = pool.query.bind(pool);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (pool as any).query = (sql: string, params: unknown) => {
    captured.push({ sql, params });
    return original(sql, params as never);
  };
  try {
    await fn();
  } finally {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (pool as any).query = original;
  }
  return captured;
}

async function explain(label: string, fn: () => Promise<unknown>) {
  for (const [i, { sql, params }] of (await capture(fn)).entries()) {
    const [rows] = await pool.query(`EXPLAIN ${sql}`, params as never);
    console.log(`\n### ${label}${i ? ` (statement ${i + 1})` : ''}`);
    console.table(
      (rows as Record<string, unknown>[]).map((r) => ({
        id: r.id,
        select_type: r.select_type,
        table: r.table,
        type: r.type,
        key: r.key,
        rows: r.rows,
        Extra: r.Extra,
      })),
    );
  }
}

async function main() {
  await pool.query(`DELETE FROM users WHERE ${BENCH}`);
  try {
    await loadData();
    const [[{ userId, apps }]] = (await pool.query(
      `SELECT MIN(u.id) AS userId, (SELECT COUNT(*) FROM applications) AS apps FROM users u WHERE u.${BENCH}`,
    )) as unknown as [[{ userId: number; apps: number }]];
    console.log(`${apps} applications in total; explaining queries for user ${userId}`);

    await explain('Board: list applications', () =>
      applicationsRepository.list(userId, { sort: 'position', page: 1, limit: 200 }),
    );
    await explain('Skill Radar', () => skillsRepository.insights(userId, false));
    await explain('Dashboard: by status', () => insightsRepository.countByStatus(userId));
    await explain('Dashboard: applications per week', () => insightsRepository.weekly(userId, 12));
    await explain('Dashboard: funnel', () => insightsRepository.funnel(userId));
    await explain('Dashboard: median days to first round', () =>
      insightsRepository.medianDaysToFirstRound(userId),
    );
    await explain('Dashboard: upcoming rounds', () => insightsRepository.upcoming(userId, 14));
  } finally {
    await pool.query(`DELETE FROM users WHERE ${BENCH}`); // cascades to everything above
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
