import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app, pool, resetDb } from '../helpers';

const URL = '/api/v1/internal/reset-demo';

describe('Scheduled demo reset', () => {
  beforeAll(() => resetDb());
  afterAll(() => pool.end());

  it('refuses calls without the cron secret', async () => {
    expect((await request(app).get(URL)).status).toBe(401);
    expect((await request(app).get(URL).set('Authorization', 'Bearer wrong')).status).toBe(401);
  });

  it('re-creates the demo account, and can run again', async () => {
    for (let run = 0; run < 2; run++) {
      const res = await request(app).get(URL).set('Authorization', 'Bearer test-cron-secret-0123456789');
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ email: 'demo@jobtrail.dev', applications: 5 });
    }
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'demo@jobtrail.dev', password: 'demo1234' });
    expect(login.status).toBe(200);
    const apps = await request(app)
      .get('/api/v1/applications')
      .set('Authorization', `Bearer ${login.body.accessToken}`);
    expect(apps.body.meta.total).toBe(5);
  });
});
