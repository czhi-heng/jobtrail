import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app, pool, registerUser, resetDb } from '../helpers';

type User = Awaited<ReturnType<typeof registerUser>>;

describe('Interview rounds API', () => {
  let alice: User;
  let bob: User;
  let appId: number;

  beforeAll(async () => {
    await resetDb();
    alice = await registerUser('Alice');
    bob = await registerUser('Bob');
    const created = await alice.post('/api/v1/applications', {
      company: 'Acme',
      roleTitle: 'Engineer',
      status: 'applied',
    });
    appId = created.body.data.id;
  });
  afterAll(() => pool.end());

  const rounds = (u: User) => u.get(`/api/v1/applications/${appId}/rounds`);

  it('creates a round, defaulting the title and outcome', async () => {
    const res = await alice.post(`/api/v1/applications/${appId}/rounds`, {
      roundType: 'online_assessment',
      scheduledAt: '2026-12-05T09:30:00+08:00',
      durationMin: 90,
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      applicationId: appId,
      roundType: 'online_assessment',
      title: 'Online assessment',
      outcome: 'pending',
      durationMin: 90,
      // Stored and returned in UTC.
      scheduledAt: '2026-12-05T01:30:00Z',
    });
  });

  it('lists rounds by date with unscheduled ones last', async () => {
    await alice.post(`/api/v1/applications/${appId}/rounds`, { roundType: 'final', title: 'Panel' });
    await alice.post(`/api/v1/applications/${appId}/rounds`, {
      roundType: 'recruiter_call',
      scheduledAt: '2026-12-01T10:00:00Z',
    });
    const res = await rounds(alice);
    expect(res.status).toBe(200);
    expect(res.body.data.map((r: { title: string }) => r.title)).toEqual([
      'Recruiter call',
      'Online assessment',
      'Panel',
    ]);
  });

  it('validates the body', async () => {
    const res = await alice.post(`/api/v1/applications/${appId}/rounds`, {
      roundType: 'karaoke',
      scheduledAt: 'next tuesday',
      durationMin: 0,
    });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.details).sort()).toEqual(['durationMin', 'roundType', 'scheduledAt']);

    const empty = await alice.patch('/api/v1/rounds/1', {});
    expect(empty.status).toBe(400);
  });

  it('updates outcome, notes and schedule; null clears the date', async () => {
    const created = await alice.post(`/api/v1/applications/${appId}/rounds`, {
      roundType: 'live_coding',
      scheduledAt: '2026-12-10T02:00:00Z',
    });
    const id = created.body.data.id;
    const res = await alice.patch(`/api/v1/rounds/${id}`, {
      outcome: 'passed',
      notes: 'Two-sum variant',
      scheduledAt: null,
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ outcome: 'passed', notes: 'Two-sum variant', scheduledAt: null });
  });

  it('deletes a round', async () => {
    const created = await alice.post(`/api/v1/applications/${appId}/rounds`, { roundType: 'other' });
    const id = created.body.data.id;
    expect((await alice.del(`/api/v1/rounds/${id}`)).status).toBe(204);
    expect((await alice.del(`/api/v1/rounds/${id}`)).status).toBe(404);
  });

  it("never exposes or changes another user's rounds", async () => {
    const created = await alice.post(`/api/v1/applications/${appId}/rounds`, { roundType: 'technical' });
    const id = created.body.data.id;

    expect((await rounds(bob)).status).toBe(404);
    expect((await bob.post(`/api/v1/applications/${appId}/rounds`, { roundType: 'technical' })).status).toBe(
      404,
    );
    expect((await bob.patch(`/api/v1/rounds/${id}`, { outcome: 'failed' })).status).toBe(404);
    expect((await bob.del(`/api/v1/rounds/${id}`)).status).toBe(404);

    const mine = await rounds(alice);
    expect(mine.body.data.find((r: { id: number }) => r.id === id).outcome).toBe('pending');
  });

  it('requires authentication', async () => {
    expect((await request(app).get(`/api/v1/applications/${appId}/rounds`)).status).toBe(401);
    expect((await request(app).delete('/api/v1/rounds/1')).status).toBe(401);
  });

  it('removes rounds together with their application', async () => {
    const other = await alice.post('/api/v1/applications', { company: 'Temp', roleTitle: 'Dev' });
    const otherId = other.body.data.id;
    await alice.post(`/api/v1/applications/${otherId}/rounds`, { roundType: 'technical' });
    await alice.del(`/api/v1/applications/${otherId}`);
    const [rows] = await pool.query('SELECT COUNT(*) AS n FROM interview_rounds WHERE application_id = ?', [
      otherId,
    ]);
    expect(Number((rows as { n: number }[])[0].n)).toBe(0);
  });
});
