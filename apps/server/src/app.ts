import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { DemoAccountId, HealthResponse } from '@oddform/types';
import { env } from './config/env.js';
import { checkDatabaseHealth } from './config/database.js';
import { isDemoModeEnabled } from './demo/demoAccounts.js';
import { createDemoRouter } from './demo/demoRoutes.js';
import { ApiError, errorHandler, notFoundHandler, requestLogger } from './middleware/index.js';
import { isOriginAllowed } from './realtime/socket.js';

export interface AppDependencies {
  getConnectedClients: () => number;
  broadcastStateUpdate: (affectedStaffIds?: DemoAccountId[]) => void;
  broadcastInteractionUpdate?: (
    eventType: 'CREATED' | 'UPDATED' | 'RESET',
    record?: import('@oddform/types').CustomerInteractionRecord,
  ) => void;
  disconnectSessionToken: (token: string, reason: string) => void;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new ApiError(403, 'CORS_ORIGIN_NOT_ALLOWED', 'Origin not allowed by CORS'));
        }
      },
      credentials: true,
      exposedHeaders: ['Content-Disposition', 'X-Export-Filename', 'X-Export-Record-Count'],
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
        version: '0.1.2',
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
      phase: 'Phase 1.2 — Interactive Demonstration Environment',
      architecture: 'Centralized API + Socket.IO + Isolated Demo Store',
      demoMode: isDemoModeEnabled(),
      businessSchemasInitialized: false,
      timestamp: new Date().toISOString(),
    });
  });

  app.use(
    '/api/v1/demo',
    createDemoRouter({
      getConnectedClients: deps.getConnectedClients,
      broadcastStateUpdate: deps.broadcastStateUpdate,
      broadcastInteractionUpdate: deps.broadcastInteractionUpdate,
      disconnectSessionToken: deps.disconnectSessionToken,
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
