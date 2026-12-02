import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool, registerUser, resetDb } from '../helpers';

type User = Awaited<ReturnType<typeof registerUser>>;

const create = (u: User, body: object) => u.post('/api/v1/applications', body);
const column = async (u: User, status: string) =>
  (await u.get(`/api/v1/applications?status=${status}`)).body.data.map(
    (a: { company: string; position: number }) => `${a.company}:${a.position}`,
  );

describe('Applications API', () => {
  let alice: User;
  let bob: User;

  beforeAll(async () => {
    await resetDb();
    alice = await registerUser('Alice');
    bob = await registerUser('Bob');
  });
  afterAll(() => pool.end());

  it('creates an application and extracts skills from the JD', async () => {
    const res = await create(alice, {
      company: 'Acme',
      roleTitle: 'Full Stack Engineer',
      status: 'applied',
      jdText: 'Node.js, Express.js, Angular and MariaDB. JWT auth.',
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ company: 'Acme', status: 'applied', position: 0 });
    const names = res.body.data.skillGap.skills.map((s: { slug: string }) => s.slug).sort();
    expect(names).toEqual(['angular', 'express', 'jwt', 'mariadb', 'nodejs']);
  });

  it('sends timestamps as UTC ISO strings so browsers show the right local time', async () => {
    const res = await create(alice, { company: 'Clockwork', roleTitle: 'Dev' });
    const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
    expect(res.body.data.createdAt).toMatch(iso);
    expect(res.body.data.updatedAt).toMatch(iso);
    // Within a minute of now: proves the value really is UTC, not local time with a Z stuck on.
    expect(Math.abs(Date.parse(res.body.data.createdAt) - Date.now())).toBeLessThan(60_000);
    await alice.del(`/api/v1/applications/${res.body.data.id}`);
  });

  it('validates the body', async () => {
    const res = await create(alice, {
      company: '',
      roleTitle: 'x',
      status: 'nope',
      salaryMin: 10,
      salaryMax: 5,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toHaveProperty('company');
    expect(res.body.error.details).toHaveProperty('status');
  });

  it('lists with filtering, search and pagination metadata', async () => {
    await create(alice, { company: 'Globex', roleTitle: 'Backend Dev', status: 'applied' });
    await create(alice, { company: 'Initech', roleTitle: 'Frontend Dev', status: 'wishlist' });

    const all = await alice.get('/api/v1/applications');
    expect(all.body.meta).toMatchObject({ total: 3, page: 1 });

    const applied = await alice.get('/api/v1/applications?status=applied');
    expect(applied.body.data).toHaveLength(2);

    const search = await alice.get('/api/v1/applications?q=front');
    expect(search.body.data.map((a: { company: string }) => a.company)).toEqual(['Initech']);

    const paged = await alice.get('/api/v1/applications?limit=1&page=2&sort=company');
    expect(paged.body.data[0].company).toBe('Globex');
    expect(paged.body.meta.totalPages).toBe(3);
  });

  it("never exposes another user's data", async () => {
    const mine = await create(alice, { company: 'Secret Co', roleTitle: 'Dev' });
    const id = mine.body.data.id;

    expect((await bob.get(`/api/v1/applications/${id}`)).status).toBe(404);
    expect((await bob.patch(`/api/v1/applications/${id}`, { notes: 'hacked' })).status).toBe(404);
    expect((await bob.del(`/api/v1/applications/${id}`)).status).toBe(404);
    expect((await bob.get('/api/v1/applications')).body.data).toHaveLength(0);
  });

  it('updates fields and re-extracts skills when the JD changes', async () => {
    const created = await create(alice, { company: 'Umbrella', roleTitle: 'Dev', jdText: 'Python' });
    const id = created.body.data.id;
    const res = await alice.patch(`/api/v1/applications/${id}`, {
      notes: 'Recruiter: Jane',
      jdText: 'Angular and Docker',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.notes).toBe('Recruiter: Jane');
    expect(res.body.data.skillGap.skills.map((s: { slug: string }) => s.slug).sort()).toEqual([
      'angular',
      'docker',
    ]);
  });

  it('moves cards between and within columns keeping positions dense', async () => {
    const u = await registerUser();
    const ids: number[] = [];
    for (const company of ['A', 'B', 'C']) {
      ids.push((await create(u, { company, roleTitle: 'Dev', status: 'applied' })).body.data.id);
    }
    expect(await column(u, 'applied')).toEqual(['A:0', 'B:1', 'C:2']);

    // Reorder within a column: C to the top
    await u.patch(`/api/v1/applications/${ids[2]}/move`, { status: 'applied', position: 0 });
    expect(await column(u, 'applied')).toEqual(['C:0', 'A:1', 'B:2']);

    // Move A to interview; applied closes the gap
    const moved = await u.patch(`/api/v1/applications/${ids[0]}/move`, { status: 'interview', position: 99 });
    expect(moved.body.data).toMatchObject({ status: 'interview', position: 0 });
    expect(await column(u, 'applied')).toEqual(['C:0', 'B:1']);
    expect(await column(u, 'interview')).toEqual(['A:0']);
  });

  it('deletes and returns 404 afterwards', async () => {
    const created = await create(alice, { company: 'Temp', roleTitle: 'Dev' });
    const id = created.body.data.id;
    expect((await alice.del(`/api/v1/applications/${id}`)).status).toBe(204);
    expect((await alice.get(`/api/v1/applications/${id}`)).status).toBe(404);
  });

  it('returns 400 for a non-numeric id', async () => {
    expect((await alice.get('/api/v1/applications/abc')).status).toBe(400);
  });
});
