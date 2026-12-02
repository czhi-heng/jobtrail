import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app, pool, registerUser, resetDb } from '../helpers';

type User = Awaited<ReturnType<typeof registerUser>>;

const HOUR = 60 * 60 * 1000;
const at = (hoursFromNow: number) => new Date(Date.now() + hoursFromNow * HOUR).toISOString();

describe('Upcoming rounds API', () => {
  let alice: User;
  let bob: User;

  beforeAll(async () => {
    await resetDb();
    alice = await registerUser('Alice');
    bob = await registerUser('Bob');
    const acme = (await alice.post('/api/v1/applications', { company: 'Acme', roleTitle: 'Backend Dev' }))
      .body.data.id;
    const rounds = (body: object) => alice.post(`/api/v1/applications/${acme}/rounds`, body);

    await rounds({ roundType: 'technical', title: 'In two days', scheduledAt: at(48) });
    await rounds({ roundType: 'recruiter_call', title: 'Tomorrow', scheduledAt: at(24) });
    await rounds({ roundType: 'final', title: 'In ten days', scheduledAt: at(240) });
    await rounds({ roundType: 'technical', title: 'Yesterday', scheduledAt: at(-24) });
    await rounds({ roundType: 'other', title: 'Unscheduled' });
    await rounds({ roundType: 'technical', title: 'Cancelled', scheduledAt: at(30), outcome: 'cancelled' });

    const bobApp = (await bob.post('/api/v1/applications', { company: 'Bob Co', roleTitle: 'Dev' })).body.data
      .id;
    await bob.post(`/api/v1/applications/${bobApp}/rounds`, { roundType: 'technical', scheduledAt: at(5) });
  });
  afterAll(() => pool.end());

  it('lists my rounds in the next 7 days, soonest first, with company and role', async () => {
    const res = await alice.get('/api/v1/insights/upcoming');
    expect(res.status).toBe(200);
    expect(res.body.data.map((r: { title: string }) => r.title)).toEqual(['Tomorrow', 'In two days']);
    expect(res.body.data[0]).toMatchObject({
      company: 'Acme',
      roleTitle: 'Backend Dev',
      roundType: 'recruiter_call',
      outcome: 'pending',
    });
    expect(res.body.data[0].scheduledAt).toMatch(/Z$/);
  });

  it('accepts a custom window', async () => {
    const res = await alice.get('/api/v1/insights/upcoming?days=14');
    expect(res.body.data.map((r: { title: string }) => r.title)).toEqual([
      'Tomorrow',
      'In two days',
      'In ten days',
    ]);
  });

  it('validates the window', async () => {
    expect((await alice.get('/api/v1/insights/upcoming?days=0')).status).toBe(400);
    expect((await alice.get('/api/v1/insights/upcoming?days=365')).status).toBe(400);
  });

  it("doesn't show other users' rounds", async () => {
    const res = await bob.get('/api/v1/insights/upcoming');
    expect(res.body.data.map((r: { company: string }) => r.company)).toEqual(['Bob Co']);
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/v1/insights/upcoming')).status).toBe(401);
  });
});
