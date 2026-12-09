import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { HealthResponse } from '@oddform/types';
import { env } from './config/env.js';
import { checkDatabaseHealth } from './config/database.js';
import { errorHandler, notFoundHandler, requestLogger } from './middleware/index.js';

export interface AppDependencies {
  getConnectedClients: () => number;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ALLOWED_ORIGINS,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(requestLogger);

  app.get('/api/health', async (_req, res, next) => {
    try {
      const db = await checkDatabaseHealth();
      const payload: HealthResponse = {
        status: db.status === 'unreachable' ? 'degraded' : 'ok',
        service: 'oddform-staff-management-server',
        version: '0.1.0',
        environment: env.NODE_ENV,
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.floor(process.uptime()),
        database: db,
        realtime: {
          enabled: true,
          connectedClients: deps.getConnectedClients(),
        },
      };
      res.status(200).json(payload);
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/v1/system/status', (_req, res) => {
    res.status(200).json({
      phase: 'Phase One — Foundation Only',
      architecture: 'Centralized API + PostgreSQL + Socket.IO',
      businessSchemasInitialized: false,
      timestamp: new Date().toISOString(),
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
