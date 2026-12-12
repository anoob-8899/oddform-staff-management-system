import http from 'node:http';
import type { DemoAccountId } from '@oddform/types';
import { env } from './config/env.js';
import { closeDatabasePool } from './config/database.js';
import { createApp } from './app.js';
import { isDemoModeEnabled } from './demo/demoAccounts.js';
import { demoStore } from './demo/demoStore.js';
import { createRealtimeServer, type RealtimeController } from './realtime/socket.js';
import { logger } from './utils/logger.js';

let realtime: RealtimeController | null = null;
let isShuttingDown = false;

const app = createApp({
  getConnectedClients: () => realtime?.getConnectedClients() ?? 0,
  broadcastStateUpdate: (affectedStaffIds?: DemoAccountId[]) => {
    realtime?.broadcastStateUpdate(affectedStaffIds);
  },
  broadcastInteractionUpdate: (eventType, record) => {
    realtime?.broadcastInteractionUpdate(eventType, record);
  },
  disconnectSessionToken: (token: string, reason: string) => {
    realtime?.disconnectSessionToken(token, reason);
  },
});

const httpServer = http.createServer(app);
realtime = createRealtimeServer(httpServer);

async function startServer(): Promise<void> {
  if (isDemoModeEnabled()) {
    await demoStore.hydrateFromPersistentStorage();
  }

  httpServer.listen(env.PORT, env.HOST, () => {
    logger.info('Oddform centralized backend server started', {
      host: env.HOST,
      port: env.PORT,
      environment: env.NODE_ENV,
      demoMode: isDemoModeEnabled(),
      demoPersistence: demoStore.getPersistenceBackend(),
    });
  });
}

void startServer().catch((error) => {
  logger.error('Failed to start Oddform backend server', {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info('Shutting down server', { signal });

  const forceExitTimer = setTimeout(() => {
    logger.warn('Graceful shutdown timed out; forcing exit');
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  realtime?.io.close();
  httpServer.close(async () => {
    clearTimeout(forceExitTimer);
    await closeDatabasePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', {
    reason: reason instanceof Error ? reason.message : String(reason),
  });
});
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', { error: error.message });
  void shutdown('uncaughtException');
});
