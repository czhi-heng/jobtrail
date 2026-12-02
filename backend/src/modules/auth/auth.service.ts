import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';
import type { AccessTokenPayload } from '../../middleware/auth';
import { authRepository, type UserRow } from './auth.repository';
import type { LoginInput, RegisterInput } from './auth.schemas';
import { toIsoUtc } from '../../utils/dates';

const BCRYPT_ROUNDS = env.isTest ? 4 : 12;

export interface PublicUser {
  id: number;
  email: string;
  name: string;
  createdAt: string;
}

export interface AuthResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

export const toPublicUser = (u: UserRow): PublicUser => ({
  id: u.id,
  email: u.email,
  name: u.name,
  createdAt: toIsoUtc(u.created_at),
});

const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

function signAccessToken(user: { id: number; email: string }): string {
  const payload: AccessTokenPayload = { sub: String(user.id), email: user.email };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL as SignOptions['expiresIn'],
  });
}

/** Refresh tokens are opaque random strings (not JWTs) so they can be revoked server-side. */
async function issueRefreshToken(userId: number): Promise<string> {
  const token = crypto.randomBytes(48).toString('base64url');
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  await authRepository.saveRefreshToken(userId, hashToken(token), expiresAt);
  return token;
}

async function buildAuthResult(user: UserRow): Promise<AuthResult> {
  return {
    user: toPublicUser(user),
    accessToken: signAccessToken(user),
    refreshToken: await issueRefreshToken(user.id),
  };
}

export const authService = {
  async register(input: RegisterInput): Promise<AuthResult> {
    if (await authRepository.findUserByEmail(input.email)) {
      throw AppError.conflict('An account with this email already exists');
    }
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const id = await authRepository.createUser({ email: input.email, name: input.name, passwordHash });
    const user = (await authRepository.findUserById(id))!;
    return buildAuthResult(user);
  },

  async login(input: LoginInput): Promise<AuthResult> {
    const user = await authRepository.findUserByEmail(input.email);
    // Same error for "no such user" and "wrong password" to avoid leaking which emails exist.
    const valid = user?.password_hash ? await bcrypt.compare(input.password, user.password_hash) : false;
    if (!user || !valid) throw AppError.unauthorized('Invalid email or password');
    return buildAuthResult(user);
  },

  /** Rotation: every refresh revokes the old token and issues a new one. */
  async refresh(refreshToken: string | undefined): Promise<AuthResult> {
    if (!refreshToken) throw AppError.unauthorized('Missing refresh token');
    const tokenHash = hashToken(refreshToken);
    const stored = await authRepository.findActiveRefreshToken(tokenHash);
    if (!stored) throw AppError.unauthorized('Invalid or expired refresh token');

    await authRepository.revokeRefreshToken(tokenHash);
    const user = await authRepository.findUserById(stored.user_id);
    if (!user) throw AppError.unauthorized();
    return buildAuthResult(user);
  },

  /** Start a session for an already-authenticated user (used by OAuth sign-in). */
  async sessionFor(userId: number): Promise<AuthResult> {
    const user = await authRepository.findUserById(userId);
    if (!user) throw AppError.unauthorized();
    return buildAuthResult(user);
  },

  async logout(refreshToken: string | undefined): Promise<void> {
    if (refreshToken) await authRepository.revokeRefreshToken(hashToken(refreshToken));
  },

  async me(userId: number): Promise<PublicUser> {
    const user = await authRepository.findUserById(userId);
    if (!user) throw AppError.notFound('User');
    return toPublicUser(user);
  },
};
