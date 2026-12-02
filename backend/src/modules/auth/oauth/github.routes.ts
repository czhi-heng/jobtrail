import crypto from 'node:crypto';
import { Router, type CookieOptions, type Response } from 'express';
import { env } from '../../../config/env';
import { AppError } from '../../../utils/AppError';
import { logger } from '../../../utils/logger';
import { setRefreshCookie } from '../auth.controller';
import { authService } from '../auth.service';
import { authorizeUrl, exchangeCode, fetchProfile, GithubError } from './github.client';
import { oauthService } from './oauth.service';

export const STATE_COOKIE = 'jt_oauth_state';

const stateCookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: env.cookieSecure,
  // Lax, not Strict: the cookie must come back on the top-level redirect from github.com.
  sameSite: 'lax',
  path: '/api/v1/auth/github',
  maxAge: 10 * 60 * 1000,
  signed: true,
});

/** Send the browser back to the SPA's login page with a reason it can show. */
const failTo = (res: Response, reason: string) =>
  res.redirect(`${env.appUrl}/login?oauthError=${encodeURIComponent(reason)}`);

// GithubError reasons the login page has a specific message for.
const REASONS: Record<string, string> = {
  no_verified_email: 'github_no_email',
  email_linked_to_other_account: 'github_conflict',
};

const sameString = (a: string, b: string) =>
  a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Mounted at /api/v1/auth/github. */
export const githubRouter = Router();

githubRouter.use((_req, _res, next) => {
  if (!env.githubEnabled) throw AppError.notFound('GitHub sign-in');
  next();
});

/** Step 1: redirect to GitHub with a random `state`, remembered in a short-lived signed cookie. */
githubRouter.get('/', (_req, res) => {
  const state = crypto.randomBytes(32).toString('base64url');
  res.cookie(STATE_COOKIE, state, stateCookieOptions());
  res.redirect(authorizeUrl(state));
});

/** Steps 2–4: check state, exchange the code, find or create the user, start a session, back to the SPA. */
githubRouter.get('/callback', async (req, res) => {
  const expected: unknown = req.signedCookies?.[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, { ...stateCookieOptions(), maxAge: undefined });

  const { code, state, error } = req.query;
  if (typeof error === 'string') return failTo(res, 'github_denied');
  // CSRF protection: the state must match the one this browser was given in step 1.
  if (typeof expected !== 'string' || typeof state !== 'string' || !sameString(expected, state)) {
    return failTo(res, 'github_state');
  }
  if (typeof code !== 'string' || code.length === 0) return failTo(res, 'github_failed');

  try {
    const profile = await fetchProfile(await exchangeCode(code));
    const userId = await oauthService.userIdForGithub(profile);
    const { refreshToken } = await authService.sessionFor(userId);
    // The SPA picks the session up with POST /auth/refresh on load, like any page reload.
    setRefreshCookie(res, refreshToken);
    res.redirect(`${env.appUrl}/dashboard`);
  } catch (err) {
    if (err instanceof GithubError) {
      logger.warn({ reason: err.reason }, 'GitHub sign-in failed');
      return failTo(res, REASONS[err.reason] ?? 'github_failed');
    }
    logger.error({ err }, 'GitHub sign-in crashed');
    return failTo(res, 'github_failed');
  }
});
