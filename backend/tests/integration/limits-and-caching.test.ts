import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { errorHandler } from '../../src/middleware/error';
import { createWriteLimiter } from '../../src/middleware/rate-limit';
import { pool, registerUser, resetDb } from '../helpers';

type User = Awaited<ReturnType<typeof registerUser>>;

describe('Per-user write limit', () => {
  // A tiny app with a limit of 3, where the "user" comes from a header instead of a JWT.
  const limited = express();
  limited.use((req, res, next) => {
    res.locals.userId = Number(req.headers['x-user']);
    next();
  });
  limited.use(createWriteLimiter(3));
  limited.all('/thing', (_req, res) => res.json({ ok: true }));
  limited.use(errorHandler);

  const write = (user: number) => request(limited).post('/thing').set('X-User', String(user));

  it('rejects writes over the limit with 429 and the usual error shape', async () => {
    for (let i = 0; i < 3; i++) expect((await write(1)).status).toBe(200);
    const res = await write(1);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('gives each user their own budget', async () => {
    expect((await write(2)).status).toBe(200);
  });

  it('never limits reads', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await request(limited).get('/thing').set('X-User', '1');
      expect(res.status).toBe(200);
    }
  });
});

describe('API limits and caching', () => {
  let u: User;

  beforeAll(async () => {
    await resetDb();
    u = await registerUser();
  });
  afterAll(() => pool.end());

  it('reports the write budget on authenticated writes', async () => {
    const res = await u.post('/api/v1/applications', { company: 'Acme', roleTitle: 'Dev' });
    expect(res.status).toBe(201);
    expect(res.headers['ratelimit-policy']).toMatch(/q=10000; w=60/);
    expect(res.headers['ratelimit']).toBeDefined();
  });

  it('serves the skill dictionary with a strong ETag and answers 304 when unchanged', async () => {
    const first = await u.get('/api/v1/skills');
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toBe('private, max-age=3600');
    const etag = first.headers['etag'];
    expect(etag).toMatch(/^"[\w-]{22}"$/);

    const again = await u.get('/api/v1/skills').set('If-None-Match', etag);
    expect(again.status).toBe(304);
    expect(again.text).toBe('');

    const stale = await u.get('/api/v1/skills').set('If-None-Match', '"something-else"');
    expect(stale.status).toBe(200);
    expect(stale.body.data).toEqual(first.body.data);
  });
});
