import pino from 'pino';
import { env } from '../config/env';

export const logger = pino({
  level: env.isTest ? 'silent' : env.isProd ? 'info' : 'debug',
  redact: ['req.headers.authorization', 'req.headers.cookie'],
  transport: env.isProd || env.isTest ? undefined : { target: 'pino-pretty', options: { singleLine: true } },
});
