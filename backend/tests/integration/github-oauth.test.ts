import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { app, pool, registerUser, resetDb } from '../helpers';

const APP_URL = 'http://localhost:4200';

interface FakeGithubUser {
  id: number;
  login: string;
  name: string | null;
  emails: { email: string; primary: boolean; verified: boolean }[];
}

/** Replace the three GitHub HTTP calls with canned answers. Returns the spy to inspect calls. */
function mockGithub(user: FakeGithubUser, { tokenError }: { tokenError?: string } = {}) {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url === 'https://github.com/login/oauth/access_token') {
      return tokenError ? json({ error: tokenError }) : json({ access_token: 'gho_test' });
    }
    if (url === 'https://api.github.com/user')
      return json({ id: user.id, login: user.login, name: user.name });
    if (url === 'https://api.github.com/user/emails') return json(user.emails);
    throw new Error(`Unexpected fetch ${url}`);
  });
}

/** Step 1: hit /auth/github, return the state GitHub would echo back and the browser's state cookie. */
async function start() {
  const res = await request(app).get('/api/v1/auth/github');
  const location = new URL(res.headers.location);
  const cookies = res.headers['set-cookie'] as unknown as string[];
  return {
    res,
    location,
    state: location.searchParams.get('state')!,
    stateCookie: cookies.find((c) => c.startsWith('jt_oauth_state='))!.split(';')[0],
  };
}

async function callback(query: string, cookie?: string) {
  const req = request(app).get(`/api/v1/auth/github/callback?${query}`);
  if (cookie) req.set('Cookie', cookie);
  return req;
}

/** Use the refresh cookie the callback set, exactly like the SPA does on load. */
async function sessionFrom(res: request.Response) {
  const cookies = res.headers['set-cookie'] as unknown as string[];
  const refresh = cookies.find((c) => c.startsWith('jt_refresh='))!.split(';')[0];
  return request(app).post('/api/v1/auth/refresh').set('Cookie', refresh);
}

const octocat: FakeGithubUser = {
  id: 583231,
  login: 'octocat',
  name: 'The Octocat',
  emails: [
    { email: 'octo@old.dev', primary: false, verified: false },
    { email: 'Octocat@GitHub.dev', primary: true, verified: true },
  ],
};

describe('GitHub OAuth', () => {
  beforeAll(() => resetDb());
  afterEach(() => vi.restoreAllMocks());
  afterAll(() => pool.end());

  it('advertises GitHub as a provider when configured', async () => {
    const res = await request(app).get('/api/v1/auth/providers');
    expect(res.body.data).toEqual({ github: true });
  });

  it('redirects to GitHub with client id, callback, scopes and a state cookie', async () => {
    const { res, location, state } = await start();
    expect(res.status).toBe(302);
    expect(location.origin + location.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(location.searchParams.get('client_id')).toBe('test-client-id');
    expect(location.searchParams.get('redirect_uri')).toBe(`${APP_URL}/api/v1/auth/github/callback`);
    expect(location.searchParams.get('scope')).toBe('read:user user:email');
    expect(state).toMatch(/^[\w-]{43}$/);
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth\/github/);
  });

  it('creates a user on first sign-in and starts a session', async () => {
    const fetchSpy = mockGithub(octocat);
    const { state, stateCookie } = await start();
    const res = await callback(`code=abc&state=${state}`, stateCookie);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(`${APP_URL}/dashboard`);
    // The code is exchanged server-to-server with the client secret.
    const tokenCall = fetchSpy.mock.calls.find(([url]) => String(url).includes('access_token'))!;
    expect(JSON.parse(String(tokenCall[1]?.body))).toMatchObject({
      client_id: 'test-client-id',
      client_secret: 'test-client-secret',
      code: 'abc',
    });

    const session = await sessionFrom(res);
    expect(session.status).toBe(200);
    // Primary verified email, lower-cased; display name from the profile.
    expect(session.body.user).toMatchObject({ email: 'octocat@github.dev', name: 'The Octocat' });
  });

  it('signs the same GitHub user into the same account next time', async () => {
    mockGithub({
      ...octocat,
      name: 'Renamed',
      emails: [{ email: 'new@x.dev', primary: true, verified: true }],
    });
    const { state, stateCookie } = await start();
    const res = await callback(`code=again&state=${state}`, stateCookie);
    const session = await sessionFrom(res);
    expect(session.body.user.email).toBe('octocat@github.dev');
  });

  it('links to an existing account with the same verified email', async () => {
    const existing = await registerUser('Existing');
    mockGithub({
      id: 42,
      login: 'exists',
      name: null,
      emails: [{ email: existing.email, primary: true, verified: true }],
    });
    const { state, stateCookie } = await start();
    const session = await sessionFrom(await callback(`code=x&state=${state}`, stateCookie));
    expect(session.body.user.id).toBe(existing.user.id);
  });

  it('rejects a state that does not match the cookie (CSRF)', async () => {
    const fetchSpy = mockGithub(octocat);
    const { stateCookie } = await start();
    const res = await callback('code=abc&state=forged', stateCookie);
    expect(res.headers.location).toBe(`${APP_URL}/login?oauthError=github_state`);
    expect(fetchSpy).not.toHaveBeenCalled();

    const { state } = await start();
    const noCookie = await callback(`code=abc&state=${state}`);
    expect(noCookie.headers.location).toBe(`${APP_URL}/login?oauthError=github_state`);
  });

  it('rejects a tampered state cookie', async () => {
    const { state } = await start();
    const res = await callback(`code=abc&state=${state}`, `jt_oauth_state=${state}`); // unsigned
    expect(res.headers.location).toBe(`${APP_URL}/login?oauthError=github_state`);
  });

  it('handles the user cancelling on GitHub', async () => {
    const { state, stateCookie } = await start();
    const res = await callback(`error=access_denied&state=${state}`, stateCookie);
    expect(res.headers.location).toBe(`${APP_URL}/login?oauthError=github_denied`);
  });

  it('handles a code GitHub refuses', async () => {
    mockGithub(octocat, { tokenError: 'bad_verification_code' });
    const { state, stateCookie } = await start();
    const res = await callback(`code=expired&state=${state}`, stateCookie);
    expect(res.headers.location).toBe(`${APP_URL}/login?oauthError=github_failed`);
    expect((res.headers['set-cookie'] as unknown as string[]).some((c) => c.startsWith('jt_refresh='))).toBe(
      false,
    );
  });

  it('refuses a GitHub account without a verified email', async () => {
    mockGithub({
      id: 7,
      login: 'ghost',
      name: null,
      emails: [{ email: 'g@x.dev', primary: true, verified: false }],
    });
    const { state, stateCookie } = await start();
    const res = await callback(`code=abc&state=${state}`, stateCookie);
    expect(res.headers.location).toBe(`${APP_URL}/login?oauthError=github_no_email`);
  });

  it('accounts created through GitHub cannot log in with a password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'octocat@github.dev', password: 'anything-at-all' });
    expect(res.status).toBe(401);
  });
});
