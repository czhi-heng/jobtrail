import bcrypt from 'bcryptjs';
import { pool } from './pool';
import { migrate } from './migrate';
import { authService } from '../modules/auth/auth.service';
import { applicationsService } from '../modules/applications/applications.service';
import { skillsService } from '../modules/skills/skills.service';
import { z } from 'zod';
import { createApplicationSchema } from '../modules/applications/applications.schemas';
import { prepService } from '../modules/prep/prep.service';
import { roundsService } from '../modules/rounds/rounds.service';
import { createRoundSchema, type RoundOutcome, type RoundType } from '../modules/rounds/rounds.schemas';

/**
 * Creates (or resets) the public demo account so recruiters can try the live app without signing up.
 *   email: demo@jobtrail.dev   password: demo1234
 */
const DEMO = { email: 'demo@jobtrail.dev', name: 'Demo User', password: 'demo1234' };

const DAY = 24 * 60 * 60 * 1000;
/** Dates are relative to today so the dashboard always looks alive after a nightly reset. */
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
/** A round `days` from now at `hourUtc`:00 UTC (negative = in the past). */
const inDays = (days: number, hourUtc: number) =>
  `${new Date(Date.now() + days * DAY).toISOString().slice(0, 10)}T${String(hourUtc).padStart(2, '0')}:00:00Z`;

interface DemoRound {
  roundType: RoundType;
  title?: string;
  scheduledAt?: string;
  durationMin?: number;
  outcome?: RoundOutcome;
  notes?: string;
}

const applications: (z.input<typeof createApplicationSchema> & { rounds?: DemoRound[]; prep?: string[] })[] =
  [
    {
      company: 'Nimbus Labs',
      roleTitle: 'Full Stack Engineer',
      status: 'interview',
      location: 'Singapore',
      appliedAt: daysAgo(14),
      rounds: [
        { roundType: 'recruiter_call', scheduledAt: inDays(-10, 2), durationMin: 30, outcome: 'passed' },
        {
          roundType: 'live_coding',
          scheduledAt: inDays(2, 6),
          durationMin: 60,
          notes: 'Pair programming on a small Express API. Bring questions about the team.',
        },
        { roundType: 'final', title: 'Panel with the CTO' },
      ],
      prep: ['Read the engineering blog', 'Practise a REST endpoint with validation in 30 minutes'],
      jdText:
        'Develop web applications using Node.js, Express.js and Angular. Design RESTful APIs. Work with MariaDB and SQL. ' +
        'Responsive designs with Tailwind CSS or Bootstrap. Unit tests, code reviews, Git, agile. Nice to have: TypeScript, ' +
        'CI/CD, AWS or Azure, JWT and OAuth2, Linux servers.',
    },
    {
      company: 'Harbourline',
      roleTitle: 'Junior Backend Developer',
      status: 'assessment',
      location: 'Singapore (Hybrid)',
      appliedAt: daysAgo(12),
      rounds: [
        {
          roundType: 'online_assessment',
          title: 'HackerRank test',
          scheduledAt: inDays(1, 9),
          durationMin: 90,
        },
      ],
      jdText:
        'Build REST APIs in Node.js with TypeScript and PostgreSQL. Docker, GitHub Actions CI/CD, AWS. Jest unit testing.',
    },
    {
      company: 'Pixelforge',
      roleTitle: 'Frontend Developer (Angular)',
      status: 'applied',
      appliedAt: daysAgo(4),
      jdText:
        'Angular, TypeScript, HTML, CSS, Tailwind CSS, responsive design. REST API integration. Agile / Scrum team.',
    },
    {
      company: 'Orbit Systems',
      roleTitle: 'Software Engineer',
      status: 'rejected',
      appliedAt: daysAgo(40),
      rounds: [
        { roundType: 'online_assessment', scheduledAt: inDays(-33, 8), durationMin: 75, outcome: 'passed' },
        { roundType: 'technical', scheduledAt: inDays(-26, 3), durationMin: 60, outcome: 'failed' },
      ],
      jdText: 'Java, Spring Boot, MySQL, REST, Docker, Kubernetes, AWS.',
    },
    {
      company: 'Tidewater Tech',
      roleTitle: 'Full Stack Developer',
      status: 'wishlist',
      jdText: 'React, Node.js, Express, MongoDB, Docker, CI/CD.',
    },
  ];

const myRatings: Record<string, number> = {
  typescript: 4,
  javascript: 4,
  nodejs: 3,
  express: 3,
  angular: 2,
  nextjs: 4,
  react: 4,
  sql: 3,
  mariadb: 2,
  postgresql: 3,
  tailwind: 4,
  git: 4,
  docker: 3,
  java: 3,
  'rest-api': 4,
};

/** Delete the demo user (cascading to all its data) and create it again. Used by the CLI and the nightly job. */
export async function seedDemo(): Promise<{ email: string; applications: number }> {
  await migrate({ log: false });
  await pool.query('DELETE FROM users WHERE email = ?', [DEMO.email]);
  const { user } = await authService.register(DEMO);
  // sanity check that the stored hash matches the documented password
  const [[row]] = (await pool.query('SELECT password_hash FROM users WHERE id = ?', [
    user.id,
  ])) as unknown as [{ password_hash: string }[]];
  if (!(await bcrypt.compare(DEMO.password, row.password_hash))) throw new Error('Demo password mismatch');

  const { skills } = await skillsService.dictionary();
  const ratings = skills
    .filter((s) => myRatings[s.slug])
    .map((s) => ({ skillId: s.id, rating: myRatings[s.slug] }));
  await skillsService.setMine(user.id, ratings);

  for (const { rounds = [], prep = [], ...app } of applications) {
    const created = await applicationsService.create(user.id, createApplicationSchema.parse(app));
    for (const round of rounds) {
      await roundsService.create(user.id, created.id, createRoundSchema.parse(round));
    }
    for (const text of prep) await prepService.create(user.id, created.id, { text });
  }

  return { email: DEMO.email, applications: applications.length };
}

if (require.main === module) {
  seedDemo()
    .then(({ email, applications: n }) => {
      console.log(`✔ seeded demo user ${email} / ${DEMO.password} with ${n} applications`);
      return pool.end();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await pool.end();
      process.exit(1);
    });
}
