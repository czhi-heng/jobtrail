import express from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { errorHandler } from '../../src/middleware/error';
import { requestId } from '../../src/middleware/request-id';
import { logger } from '../../src/utils/logger';
import { app, pool } from '../helpers';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('X-Request-Id', () => {
  afterAll(() => pool.end());

  it('generates an id for every response', async () => {
    const a = await request(app).get('/api/health');
    const b = await request(app).get('/api/health');
    expect(a.headers['x-request-id']).toMatch(UUID);
    expect(b.headers['x-request-id']).toMatch(UUID);
    expect(a.headers['x-request-id']).not.toBe(b.headers['x-request-id']);
  });

  it("reuses the caller's id when it is plain", async () => {
    const res = await request(app).get('/api/health').set('X-Request-Id', 'nginx-1234.abc');
    expect(res.headers['x-request-id']).toBe('nginx-1234.abc');
  });

  it('replaces ids that are too long or contain odd characters', async () => {
    for (const bad of ['a'.repeat(129), 'two words', 'line\\nbreak', '<script>']) {
      const res = await request(app).get('/api/health').set('X-Request-Id', bad);
      expect(res.headers['x-request-id']).toMatch(UUID);
    }
  });

  it('puts the same id in error bodies', async () => {
    const res = await request(app).get('/api/nope').set('X-Request-Id', 'trace-42');
    expect(res.status).toBe(404);
    expect(res.headers['x-request-id']).toBe('trace-42');
    expect(res.body.error).toMatchObject({ code: 'NOT_FOUND', requestId: 'trace-42' });

    const unauth = await request(app).get('/api/v1/applications');
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.requestId).toBe(unauth.headers['x-request-id']);
  });

  it('lets the browser read the header across origins', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:4200');
    expect(res.headers['access-control-expose-headers']).toContain('X-Request-Id');
  });

  it('hides internals of unexpected errors but keeps the id to find them in the logs', async () => {
    const crashy = express();
    crashy.use(pinoHttp({ logger, genReqId: requestId, autoLogging: false }));
    crashy.get('/boom', () => {
      throw new Error('secret stack detail');
    });
    crashy.use(errorHandler);

    const res = await request(crashy).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong',
        requestId: res.headers['x-request-id'],
      },
    });
  });
});
