import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app, pool, registerUser, resetDb } from '../helpers';

type User = Awaited<ReturnType<typeof registerUser>>;

const DAY = 24 * 60 * 60 * 1000;
/** YYYY-MM-DD for `offset` days from today (UTC, like the database). */
const date = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
/** Noon UTC on that day, as an ISO timestamp. */
const noon = (offset: number) => `${date(offset)}T12:00:00Z`;

describe('Pipeline insights API', () => {
  let alice: User;

  beforeAll(async () => {
    await resetDb();
    alice = await registerUser('Alice');
    const add = async (body: object) => (await alice.post('/api/v1/applications', body)).body.data.id;

    // Not applied yet: excluded from the funnel.
    await add({ company: 'A', roleTitle: 'Dev', status: 'wishlist' });
    // Applied today, no reply.
    await add({ company: 'B', roleTitle: 'Dev', status: 'applied', appliedAt: date(0) });
    // Rejected after a live coding round: still counts as reaching the interview stage.
    const c = await add({ company: 'C', roleTitle: 'Dev', status: 'rejected', appliedAt: date(-10) });
    await alice.post(`/api/v1/applications/${c}/rounds`, { roundType: 'live_coding', scheduledAt: noon(-5) });
    // In the assessment stage with an OA tomorrow.
    const d = await add({ company: 'D', roleTitle: 'Dev', status: 'assessment', appliedAt: date(-3) });
    await alice.post(`/api/v1/applications/${d}/rounds`, {
      roundType: 'online_assessment',
      scheduledAt: noon(1),
    });
    // An offer.
    await add({ company: 'E', roleTitle: 'Dev', status: 'offer', appliedAt: date(-20) });
  });
  afterAll(() => pool.end());

  it('counts applications per status', async () => {
    const res = await alice.get('/api/v1/insights/pipeline');
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(5);
    expect(res.body.data.byStatus).toEqual({
      wishlist: 1,
      applied: 1,
      assessment: 1,
      interview: 0,
      offer: 1,
      rejected: 1,
    });
  });

  it('computes the funnel from statuses and rounds', async () => {
    const { funnel, responseRate } = (await alice.get('/api/v1/insights/pipeline')).body.data;
    expect(funnel).toEqual([
      { stage: 'applied', count: 4, pct: 100 },
      { stage: 'assessment', count: 3, pct: 75 },
      { stage: 'interview', count: 2, pct: 50 },
      { stage: 'offer', count: 1, pct: 25 },
    ]);
    // C, D and E heard back (a rejection is a response); B didn't.
    expect(responseRate).toBe(75);
  });

  it('returns 12 zero-filled ISO weeks ending with the current week', async () => {
    const { weekly } = (await alice.get('/api/v1/insights/pipeline')).body.data;
    expect(weekly).toHaveLength(12);
    const total = weekly.reduce((sum: number, w: { applications: number }) => sum + w.applications, 0);
    expect(total).toBe(4);

    const last = weekly[11];
    const monday = new Date(`${last.weekStart}T00:00:00Z`);
    expect(monday.getUTCDay()).toBe(1);
    expect(Date.now() - monday.getTime()).toBeLessThan(7 * DAY);
    expect(last.applications).toBeGreaterThanOrEqual(1); // B was applied today
    expect(String(last.yearWeek)).toMatch(/^\d{6}$/);
  });

  it('reports the median days from applying to the first round', async () => {
    const { medianDaysToFirstRound, firstRoundSample } = (await alice.get('/api/v1/insights/pipeline')).body
      .data;
    // C: 10 days ago → 5 days ago = 5. D: 3 days ago → tomorrow = 4.
    expect(firstRoundSample).toBe(2);
    expect(medianDaysToFirstRound).toBe(4.5);
  });

  it('handles a user with no applications', async () => {
    const empty = await registerUser('Empty');
    const { data } = (await empty.get('/api/v1/insights/pipeline')).body;
    expect(data.total).toBe(0);
    expect(data.responseRate).toBeNull();
    expect(data.medianDaysToFirstRound).toBeNull();
    expect(data.funnel[0]).toEqual({ stage: 'applied', count: 0, pct: null });
    expect(data.weekly.every((w: { applications: number }) => w.applications === 0)).toBe(true);
  });

  it("only counts the current user's data", async () => {
    const bob = await registerUser('Bob');
    await bob.post('/api/v1/applications', {
      company: 'X',
      roleTitle: 'Dev',
      status: 'offer',
      appliedAt: date(0),
    });
    const { data } = (await alice.get('/api/v1/insights/pipeline')).body;
    expect(data.total).toBe(5);
    expect(data.byStatus.offer).toBe(1);
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/v1/insights/pipeline')).status).toBe(401);
  });
});
