import fs from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { env } from './config/env';
import { pool } from './db/pool';
import { errorHandler, notFoundHandler } from './middleware/error';
import { REQUEST_ID_HEADER, requestId } from './middleware/request-id';
import { applicationsRouter } from './modules/applications/applications.routes';
import { authRouter } from './modules/auth/auth.routes';
import { insightsRouter } from './modules/insights/insights.routes';
import { internalRouter } from './modules/internal/internal.routes';
import { prepRouter } from './modules/prep/prep.routes';
import { roundsRouter } from './modules/rounds/rounds.routes';
import { skillsRouter } from './modules/skills/skills.routes';
import { logger } from './utils/logger';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1); // behind Nginx in production
  // First, so every log line and every response (errors included) carries the request id.
  app.use(pinoHttp({ logger, genReqId: requestId, autoLogging: !env.isTest }));
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins, credentials: true, exposedHeaders: [REQUEST_ID_HEADER] }));
  app.use(compression());
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser(env.cookieSecret));

  app.get('/api/health', async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
  });

  const openapi = YAML.parse(fs.readFileSync(path.join(__dirname, 'docs', 'openapi.yaml'), 'utf8'));
  app.get('/api/docs.json', (_req, res) => res.json(openapi));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'JobTrail API' }));

  const v1 = express.Router();
  v1.use('/auth', authRouter);
  v1.use('/applications', applicationsRouter);
  v1.use('/insights', insightsRouter);
  v1.use('/internal', internalRouter); // before the routers mounted at '/', which require a user
  v1.use('/', roundsRouter);
  v1.use('/', prepRouter);
  v1.use('/', skillsRouter);
  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
