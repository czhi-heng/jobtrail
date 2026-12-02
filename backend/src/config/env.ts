import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env', quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).default(3000),
  CORS_ORIGINS: z.string().default('http://localhost:4200'),
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().default(3306),
  DB_USER: z.string(),
  DB_PASSWORD: z.string(),
  DB_NAME: z.string(),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  // Defaults to true in production. Set false only when serving over plain http (e.g. local Docker).
  COOKIE_SECURE: z.stringbool().optional(),
  // Public URL of the SPA, where OAuth callbacks send the browser. Defaults to the first CORS origin.
  APP_URL: z.url().optional(),
  // GitHub sign-in is enabled only when both are set (create an OAuth App at github.com/settings/developers).
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  // Managed databases (e.g. MariaDB Cloud) require TLS. DB_SSL_CA is the provider's CA in PEM form,
  // only needed if it isn't publicly trusted (literal \n sequences are allowed for one-line env values).
  DB_SSL: z.stringbool().default(false),
  DB_SSL_CA: z.string().optional(),
  // Connections per API process. Keep it small on serverless, where many instances may run at once.
  DB_POOL_LIMIT: z.coerce.number().int().positive().default(10),
  // Shared secret for scheduled jobs (Vercel Cron sends it as a Bearer token). Unset = endpoint off.
  CRON_SECRET: z.string().min(16).optional(),
  // Writes (POST/PUT/PATCH/DELETE) allowed per signed-in user per minute.
  WRITE_RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(120),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Fail fast on boot: a misconfigured server is worse than one that refuses to start.
  console.error('Invalid environment configuration:', z.prettifyError(parsed.error));
  process.exit(1);
}

const corsOrigins = parsed.data.CORS_ORIGINS.split(',').map((o) => o.trim());

export const env = {
  ...parsed.data,
  corsOrigins,
  appUrl: (parsed.data.APP_URL ?? corsOrigins[0]).replace(/\/$/, ''),
  // Key for signed cookies (OAuth state), derived so it never equals the JWT key itself.
  cookieSecret: crypto
    .createHmac('sha256', parsed.data.JWT_ACCESS_SECRET)
    .update('cookie-signing')
    .digest('hex'),
  githubEnabled: Boolean(parsed.data.GITHUB_CLIENT_ID && parsed.data.GITHUB_CLIENT_SECRET),
  isProd: parsed.data.NODE_ENV === 'production',
  cookieSecure: parsed.data.COOKIE_SECURE ?? parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
};
