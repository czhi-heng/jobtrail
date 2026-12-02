import { env } from '../../../config/env';

export const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
export const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
export const GITHUB_API = 'https://api.github.com';

export interface GithubProfile {
  id: number;
  login: string;
  name: string | null;
  /** Primary, verified email, or null if the account has none. */
  email: string | null;
}

/** Thrown when GitHub refuses or returns something unexpected; the callback turns it into a redirect. */
export class GithubError extends Error {
  constructor(public readonly reason: string) {
    super(`GitHub OAuth failed: ${reason}`);
  }
}

export const githubCallbackUrl = () => `${env.appUrl}/api/v1/auth/github/callback`;

export function authorizeUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID!,
    redirect_uri: githubCallbackUrl(),
    scope: 'read:user user:email',
    state,
    allow_signup: 'true',
  });
  return `${GITHUB_AUTHORIZE_URL}?${params}`;
}

/** Step 2 of the Authorization Code flow: trade the one-time code for an access token (server to server). */
export async function exchangeCode(code: string): Promise<string> {
  const res = await fetch(GITHUB_TOKEN_URL, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: githubCallbackUrl(),
    }),
  });
  // GitHub answers 200 even for a bad code, with { error } in the body.
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!res.ok || !body.access_token) throw new GithubError(body.error ?? `token endpoint ${res.status}`);
  return body.access_token;
}

async function githubGet<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${GITHUB_API}${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'JobTrail',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!res.ok) throw new GithubError(`GET ${path} ${res.status}`);
  return (await res.json()) as T;
}

/** Step 3: who is this? The public profile plus the primary verified email (which may be private). */
export async function fetchProfile(token: string): Promise<GithubProfile> {
  const [user, emails] = await Promise.all([
    githubGet<{ id: number; login: string; name: string | null }>('/user', token),
    githubGet<{ email: string; primary: boolean; verified: boolean }[]>('/user/emails', token),
  ]);
  const primary = emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);
  return { id: user.id, login: user.login, name: user.name, email: primary?.email.toLowerCase() ?? null };
}
