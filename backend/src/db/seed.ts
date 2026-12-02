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
      jdText: `About Nimbus Labs
Nimbus Labs builds scheduling and workforce software used by over 400 clinics and retail chains across Southeast Asia. We are a team of 25 engineers in Singapore, and we ship to production several times a day.

What you'll do
- Build and maintain features across our web platform, from the database to the UI
- Design RESTful APIs in Node.js and Express.js that our web and mobile apps rely on
- Develop responsive, accessible screens in Angular
- Write and tune SQL queries on MariaDB, and help shape our data model
- Take part in code reviews and share what you learn with the team
- Work in an agile team with two-week sprints, alongside design and product

What we're looking for
- 1-3 years of experience building web applications (internships and personal projects count)
- Solid JavaScript and TypeScript
- Experience with relational databases and writing SQL
- Comfortable with Git and writing unit tests
- Clear written communication in English

Nice to have
- Tailwind CSS or Bootstrap
- CI/CD pipelines and AWS or Azure
- JWT and OAuth 2.0 authentication
- Familiarity with Linux servers

What we offer
Hybrid work (3 days in our Tanjong Pagar office), a learning budget of S$1,500 a year, and a team that values mentoring.`,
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
      jdText: `Harbourline is a logistics platform that helps 2,000+ shippers track containers through Singapore's ports in real time.

The role
As a Junior Backend Developer you will join our Shipments squad and build the services behind our tracking dashboard and partner integrations.

Responsibilities
- Develop and maintain REST APIs using Node.js and TypeScript
- Model and query data in PostgreSQL
- Write unit tests with Jest and keep our test coverage healthy
- Package services with Docker and ship them through GitHub Actions CI/CD to AWS
- Investigate production issues with senior engineers and help fix them

Requirements
- Degree or diploma in Computer Science or a related field, or equivalent experience
- Good understanding of JavaScript and asynchronous programming
- Basic knowledge of SQL and relational database design
- Willingness to learn and to ask questions early

Our hiring process
A 90-minute online assessment, a technical interview with two engineers, then a chat with the engineering manager.`,
    },
    {
      company: 'Pixelforge',
      roleTitle: 'Frontend Developer (Angular)',
      status: 'applied',
      appliedAt: daysAgo(4),
      jdText: `Pixelforge is a product studio that designs and builds web apps for banks, insurers and government agencies.

We're hiring a Frontend Developer (Angular) to turn designs from our UX team into fast, accessible interfaces.

You will
- Build features in Angular with TypeScript, HTML and CSS
- Implement responsive designs that work from 320px phones to large desktop screens, using Tailwind CSS
- Integrate with REST APIs built by our backend team
- Work closely with designers in a Scrum team and join sprint planning and demos
- Care about accessibility (WCAG 2.1 AA) and page performance

You have
- At least 1 year of experience with Angular (Angular 16+ preferred)
- A good eye for detail and pixel-perfect layouts
- Experience with Git-based workflows and pull requests

Bonus points
- Experience with design systems or component libraries
- Exposure to E2E testing with Playwright or Cypress`,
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
      jdText: `Orbit Systems builds payment and settlement software for regional banks.

Software Engineer, Payments Platform

What you'll work on
- Design and build microservices in Java with Spring Boot
- Develop REST APIs consumed by internal teams and banking partners
- Work with MySQL databases holding millions of transactions a day
- Deploy services on Kubernetes using Docker images, running on AWS
- Write clean, testable code and take part in design discussions

What you bring
- 2+ years of professional experience with Java
- Strong understanding of object-oriented design and data structures
- Experience with SQL and transactional systems
- Interest in finance, reliability and secure coding

Location: Singapore, CBD. This role is fully on-site.`,
    },
    {
      company: 'Tidewater Tech',
      roleTitle: 'Full Stack Developer',
      status: 'wishlist',
      jdText: `Tidewater Tech is an early-stage startup building booking software for marine and outdoor activity operators.

Full Stack Developer (founding engineer)

As one of our first three engineers, you'll shape the product and the codebase from the ground up.

What you'll do
- Build our customer-facing web app in React
- Develop the backend with Node.js and Express.js, storing data in MongoDB
- Set up our CI/CD and deploy with Docker
- Talk to customers and turn their feedback into features

About you
- You have shipped at least one full stack web application, personal projects included
- You're comfortable owning features end to end
- You like moving fast but still write code others can maintain

Equity, flexible hours and a small, friendly team.`,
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
