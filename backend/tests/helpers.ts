import request from 'supertest';
import { createApp } from '../src/app';
import { pool } from '../src/db/pool';
import { migrate } from '../src/db/migrate';

export const app = createApp();

/** Fresh schema state for each test file: migrate once, then wipe user data. */
export async function resetDb() {
  await migrate({ log: false });
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const table of [
    'oauth_accounts',
    'prep_items',
    'interview_rounds',
    'application_skills',
    'user_skills',
    'applications',
    'refresh_tokens',
    'users',
  ]) {
    await pool.query(`TRUNCATE TABLE ${table}`);
  }
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');
}

let counter = 0;
/** Registers a new user and returns an authenticated supertest helper. */
export async function registerUser(name = 'Test User') {
  const email = `user${Date.now()}${counter++}@test.dev`;
  const res = await request(app).post('/api/v1/auth/register').send({ email, name, password: 'password123' });
  const token: string = res.body.accessToken;
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  return {
    email,
    token,
    user: res.body.user,
    cookies: res.headers['set-cookie'] as unknown as string[],
    get: (url: string) => auth(request(app).get(url)),
    post: (url: string, body?: object) => auth(request(app).post(url)).send(body),
    patch: (url: string, body?: object) => auth(request(app).patch(url)).send(body),
    put: (url: string, body?: object) => auth(request(app).put(url)).send(body),
    del: (url: string) => auth(request(app).delete(url)),
  };
}

export { pool };
