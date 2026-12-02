import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env';
import { currentUserId } from '../../middleware/auth';
import { authService, type AuthResult } from './auth.service';

export const REFRESH_COOKIE = 'jt_refresh';

const cookieOptions = (): CookieOptions => ({
  httpOnly: true, // not readable from JS → safe from XSS token theft
  secure: env.cookieSecure, // HTTPS only in production
  sameSite: 'strict',
  path: '/api/v1/auth', // only sent to auth endpoints
  maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
});

/** Set the refresh cookie on its own, for flows that redirect instead of returning JSON (OAuth). */
export function setRefreshCookie(res: Response, refreshToken: string) {
  res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions());
}

/** Access token goes in the body (kept in memory by the SPA); refresh token goes in an httpOnly cookie. */
function sendAuth(res: Response, result: AuthResult, status = 200) {
  res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOptions());
  res.status(status).json({ user: result.user, accessToken: result.accessToken });
}

export const authController = {
  async register(_req: Request, res: Response) {
    sendAuth(res, await authService.register(res.locals.body), 201);
  },
  async login(_req: Request, res: Response) {
    sendAuth(res, await authService.login(res.locals.body));
  },
  async refresh(req: Request, res: Response) {
    sendAuth(res, await authService.refresh(req.cookies?.[REFRESH_COOKIE]));
  },
  async logout(req: Request, res: Response) {
    await authService.logout(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, { ...cookieOptions(), maxAge: undefined });
    res.status(204).end();
  },
  async me(_req: Request, res: Response) {
    res.json({ user: await authService.me(currentUserId(res.locals)) });
  },
};
