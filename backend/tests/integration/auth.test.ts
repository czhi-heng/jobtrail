import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app, pool, registerUser, resetDb } from '../helpers';

const refreshCookie = (cookies: string[]) => cookies.find((c) => c.startsWith('jt_refresh='))!.split(';')[0];

describe('Auth API', () => {
  beforeAll(resetDb);
  afterAll(() => pool.end());

  it('registers a user, returns an access token and sets an httpOnly refresh cookie', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'New@Example.com', name: 'Alex', password: 'password123' });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'new@example.com', name: 'Alex' });
    expect(res.body.user.password_hash).toBeUndefined();
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.headers['set-cookie'][0]).toMatch(/jt_refresh=.+HttpOnly/);
  });

  it('rejects duplicate emails with 409', async () => {
    const body = { email: 'dup@example.com', name: 'A', password: 'password123' };
    await request(app).post('/api/v1/auth/register').send(body);
    const res = await request(app).post('/api/v1/auth/register').send(body);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('validates input', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'nope', name: '', password: '1' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.details)).toEqual(
      expect.arrayContaining(['email', 'name', 'password']),
    );
  });

  it('logs in with correct credentials and rejects wrong ones with the same message', async () => {
    const u = await registerUser();
    const ok = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: 'password123' });
    expect(ok.status).toBe(200);

    const wrongPw = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: 'bad-password' });
    const noUser = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ghost@x.dev', password: 'whatever1' });
    expect(wrongPw.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPw.body.error.message).toBe(noUser.body.error.message);
  });

  it('protects /me', async () => {
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer garbage')).status).toBe(
      401,
    );

    const u = await registerUser('Sam');
    const res = await u.get('/api/v1/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe('Sam');
  });

  it('rotates refresh tokens and rejects reuse of an old one', async () => {
    const u = await registerUser();
    const first = refreshCookie(u.cookies);

    const res = await request(app).post('/api/v1/auth/refresh').set('Cookie', first);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    const second = refreshCookie(res.headers['set-cookie'] as unknown as string[]);
    expect(second).not.toBe(first);

    const reuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', first);
    expect(reuse.status).toBe(401);
  });

  it('logout revokes the refresh token', async () => {
    const u = await registerUser();
    const cookie = refreshCookie(u.cookies);
    expect((await request(app).post('/api/v1/auth/logout').set('Cookie', cookie)).status).toBe(204);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(401);
  });
});
