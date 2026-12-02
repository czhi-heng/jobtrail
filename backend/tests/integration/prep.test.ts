import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app, pool, registerUser, resetDb } from '../helpers';

type User = Awaited<ReturnType<typeof registerUser>>;

describe('Prep checklist API', () => {
  let alice: User;
  let bob: User;
  let appId: number;
  let skillIds: Record<string, number>;

  beforeAll(async () => {
    await resetDb();
    alice = await registerUser('Alice');
    bob = await registerUser('Bob');
    const created = await alice.post('/api/v1/applications', {
      company: 'Acme',
      roleTitle: 'Engineer',
      jdText: 'Angular, Angular and more Angular. Docker. MariaDB.',
    });
    appId = created.body.data.id;
    const skills = await alice.get('/api/v1/skills');
    skillIds = Object.fromEntries(skills.body.data.map((s: { slug: string; id: number }) => [s.slug, s.id]));
  });
  afterAll(() => pool.end());

  const items = async (u: User) => (await u.get(`/api/v1/applications/${appId}/prep-items`)).body.data;

  it('creates items in order and lists them', async () => {
    const first = await alice.post(`/api/v1/applications/${appId}/prep-items`, { text: 'Research Acme' });
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ text: 'Research Acme', done: false, position: 0, skillId: null });

    await alice.post(`/api/v1/applications/${appId}/prep-items`, { text: 'Prepare questions' });
    expect((await items(alice)).map((i: { text: string }) => i.text)).toEqual([
      'Research Acme',
      'Prepare questions',
    ]);
  });

  it('validates text and rejects a round from another application', async () => {
    const empty = await alice.post(`/api/v1/applications/${appId}/prep-items`, { text: '   ' });
    expect(empty.status).toBe(400);

    const other = await alice.post('/api/v1/applications', { company: 'Other', roleTitle: 'Dev' });
    const round = await alice.post(`/api/v1/applications/${other.body.data.id}/rounds`, {
      roundType: 'technical',
    });
    const res = await alice.post(`/api/v1/applications/${appId}/prep-items`, {
      text: 'Mock interview',
      roundId: round.body.data.id,
    });
    expect(res.status).toBe(400);
  });

  it('links an item to a round of the same application', async () => {
    const round = await alice.post(`/api/v1/applications/${appId}/rounds`, { roundType: 'live_coding' });
    const res = await alice.post(`/api/v1/applications/${appId}/prep-items`, {
      text: 'Practise two-pointer problems',
      roundId: round.body.data.id,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.roundId).toBe(round.body.data.id);
  });

  it('toggles and updates an item', async () => {
    const [first] = await items(alice);
    const toggled = await alice.patch(`/api/v1/prep-items/${first.id}/toggle`);
    expect(toggled.body.data.done).toBe(true);
    const back = await alice.patch(`/api/v1/prep-items/${first.id}/toggle`);
    expect(back.body.data.done).toBe(false);

    const updated = await alice.patch(`/api/v1/prep-items/${first.id}`, {
      text: 'Read the eng blog',
      done: true,
    });
    expect(updated.body.data).toMatchObject({ text: 'Read the eng blog', done: true });
  });

  it('creates one item per gap or unrated skill, and skips duplicates on a second call', async () => {
    await alice.put('/api/v1/me/skills', {
      ratings: [
        { skillId: skillIds.angular, rating: 5 },
        { skillId: skillIds.docker, rating: 2 },
      ],
    });

    const res = await alice.post(`/api/v1/applications/${appId}/prep-items/from-gaps`);
    expect(res.status).toBe(201);
    expect(res.body.data.created).toBe(2);
    const generated = res.body.data.items.filter((i: { skillId: number | null }) => i.skillId !== null);
    expect(generated.map((i: { text: string }) => i.text).sort()).toEqual([
      'Check how well you know MariaDB',
      'Revise Docker',
    ]);

    const again = await alice.post(`/api/v1/applications/${appId}/prep-items/from-gaps`);
    expect(again.status).toBe(200);
    expect(again.body.data.created).toBe(0);
    expect(again.body.data.items).toHaveLength(res.body.data.items.length);
  });

  it('deletes an item', async () => {
    const created = await alice.post(`/api/v1/applications/${appId}/prep-items`, { text: 'Temp' });
    const id = created.body.data.id;
    expect((await alice.del(`/api/v1/prep-items/${id}`)).status).toBe(204);
    expect((await alice.del(`/api/v1/prep-items/${id}`)).status).toBe(404);
  });

  it("never exposes or changes another user's checklist", async () => {
    const [first] = await items(alice);
    expect((await bob.get(`/api/v1/applications/${appId}/prep-items`)).status).toBe(404);
    expect((await bob.post(`/api/v1/applications/${appId}/prep-items`, { text: 'x' })).status).toBe(404);
    expect((await bob.post(`/api/v1/applications/${appId}/prep-items/from-gaps`)).status).toBe(404);
    expect((await bob.patch(`/api/v1/prep-items/${first.id}`, { text: 'hacked' })).status).toBe(404);
    expect((await bob.patch(`/api/v1/prep-items/${first.id}/toggle`)).status).toBe(404);
    expect((await bob.del(`/api/v1/prep-items/${first.id}`)).status).toBe(404);
    expect((await items(alice))[0].text).toBe(first.text);
  });

  it('requires authentication', async () => {
    expect((await request(app).get(`/api/v1/applications/${appId}/prep-items`)).status).toBe(401);
    expect((await request(app).patch('/api/v1/prep-items/1/toggle')).status).toBe(401);
  });
});
