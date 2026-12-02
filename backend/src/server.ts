import { createApp } from './app';
import { env } from './config/env';
import { pool } from './db/pool';
import { logger } from './utils/logger';

const server = createApp().listen(env.PORT, () => {
  logger.info(`JobTrail API listening on http://localhost:${env.PORT} (docs: /api/docs)`);
});

// Graceful shutdown so in-flight requests finish and DB connections close cleanly (PM2 / Docker stop).
const shutdown = (signal: string) => {
  logger.info(`${signal} received, shutting down`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
