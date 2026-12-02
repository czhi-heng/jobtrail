import bcrypt from 'bcryptjs';
import { pool } from './pool';
import { migrate } from './migrate';
import { authService } from '../modules/auth/auth.service';
import { applicationsService } from '../modules/applications/applications.service';
import { skillsService } from '../modules/skills/skills.service';
import { z } from 'zod';
import { createApplicationSchema } from '../modules/applications/applications.schemas';

/**
 * Creates (or resets) the public demo account so recruiters can try the live app without signing up.
 *   email: demo@jobtrail.dev   password: demo1234
 */
const DEMO = { email: 'demo@jobtrail.dev', name: 'Demo User', password: 'demo1234' };

const applications: z.input<typeof createApplicationSchema>[] = [
  {
    company: 'Nimbus Labs',
    roleTitle: 'Full Stack Engineer',
    status: 'interview',
    location: 'Singapore',
    appliedAt: '2026-11-18',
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
    appliedAt: '2026-11-20',
    jdText:
      'Build REST APIs in Node.js with TypeScript and PostgreSQL. Docker, GitHub Actions CI/CD, AWS. Jest unit testing.',
  },
  {
    company: 'Pixelforge',
    roleTitle: 'Frontend Developer (Angular)',
    status: 'applied',
    appliedAt: '2026-11-25',
    jdText:
      'Angular, TypeScript, HTML, CSS, Tailwind CSS, responsive design. REST API integration. Agile / Scrum team.',
  },
  {
    company: 'Orbit Systems',
    roleTitle: 'Software Engineer',
    status: 'rejected',
    appliedAt: '2026-11-02',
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

async function seed() {
  await migrate({ log: false });
  await pool.query('DELETE FROM users WHERE email = ?', [DEMO.email]);
  const { user } = await authService.register(DEMO);
  // sanity check that the stored hash matches the documented password
  const [[row]] = (await pool.query('SELECT password_hash FROM users WHERE id = ?', [
    user.id,
  ])) as unknown as [{ password_hash: string }[]];
  if (!(await bcrypt.compare(DEMO.password, row.password_hash))) throw new Error('Demo password mismatch');

  for (const app of applications) {
    await applicationsService.create(user.id, createApplicationSchema.parse(app));
  }

  const skills = await skillsService.listAll();
  const ratings = skills
    .filter((s) => myRatings[s.slug])
    .map((s) => ({ skillId: s.id, rating: myRatings[s.slug] }));
  await skillsService.setMine(user.id, ratings);

  console.log(`✔ seeded demo user ${DEMO.email} / ${DEMO.password} with ${applications.length} applications`);
}

seed()
  .then(() => pool.end())
  .catch(async (err) => {
    console.error('Seed failed:', err);
    await pool.end();
    process.exit(1);
  });
