import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool, registerUser, resetDb } from '../helpers';

type User = Awaited<ReturnType<typeof registerUser>>;

describe('Skill Radar API', () => {
  let u: User;
  let skillId: Record<string, number>;

  beforeAll(async () => {
    await resetDb();
    u = await registerUser();
    const skills = (await u.get('/api/v1/skills')).body.data as { id: number; slug: string }[];
    skillId = Object.fromEntries(skills.map((s) => [s.slug, s.id]));
  });
  afterAll(() => pool.end());

  it('previews extracted skills without saving', async () => {
    const res = await u.post('/api/v1/skills/extract', { text: 'Angular and Node.js' });
    expect(res.status).toBe(200);
    expect(res.body.data.map((s: { slug: string }) => s.slug).sort()).toEqual(['angular', 'nodejs']);
  });

  it('sets, updates and removes my skill ratings', async () => {
    let res = await u.put('/api/v1/me/skills', {
      ratings: [
        { skillId: skillId.angular, rating: 2 },
        { skillId: skillId.nodejs, rating: 4 },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);

    res = await u.put('/api/v1/me/skills', { ratings: [{ skillId: skillId.nodejs, rating: null }] });
    expect(res.body.data.map((s: { slug: string }) => s.slug)).toEqual(['angular']);
  });

  it('rejects unknown skill ids and out-of-range ratings', async () => {
    expect((await u.put('/api/v1/me/skills', { ratings: [{ skillId: 999999, rating: 3 }] })).status).toBe(
      400,
    );
    expect(
      (await u.put('/api/v1/me/skills', { ratings: [{ skillId: skillId.angular, rating: 6 }] })).status,
    ).toBe(400);
  });

  it('computes the skill gap for one application', async () => {
    const app = await u.post('/api/v1/applications', {
      company: 'X',
      roleTitle: 'Dev',
      jdText: 'Angular, MariaDB',
    });
    const res = await u.get(`/api/v1/applications/${app.body.data.id}/skill-gap`);
    const bySlug = Object.fromEntries(res.body.data.skills.map((s: { slug: string }) => [s.slug, s]));
    expect(bySlug.angular).toMatchObject({ rating: 2, status: 'gap' });
    expect(bySlug.mariadb).toMatchObject({ rating: null, status: 'unrated' });
  });

  it('ranks skills by demand × low confidence across applications', async () => {
    await u.put('/api/v1/me/skills', { ratings: [{ skillId: skillId.docker, rating: 5 }] });
    await u.post('/api/v1/applications', { company: 'Y', roleTitle: 'Dev', jdText: 'Angular and Docker' });
    await u.post('/api/v1/applications', {
      company: 'Z',
      roleTitle: 'Dev',
      jdText: 'Angular and Docker',
      status: 'rejected',
    });

    const res = await u.get('/api/v1/insights/skills');
    expect(res.status).toBe(200);
    expect(res.body.totalApplications).toBe(2); // rejected excluded by default
    const angular = res.body.skills.find((s: { slug: string }) => s.slug === 'angular');
    const docker = res.body.skills.find((s: { slug: string }) => s.slug === 'docker');
    expect(angular).toMatchObject({ demand: 2, demandPct: 100, rating: 2, gapScore: 60 });
    expect(docker).toMatchObject({ demand: 1, demandPct: 50, rating: 5, gapScore: 0 });
    expect(res.body.focusNext[0].slug).toBe('angular');

    const withRejected = await u.get('/api/v1/insights/skills?includeRejected=true');
    expect(withRejected.body.totalApplications).toBe(3);
  });
});
