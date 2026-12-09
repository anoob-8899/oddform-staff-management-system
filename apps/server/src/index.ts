import http from 'node:http';
import type { DemoAccountId } from '@oddform/types';
import { env } from './config/env.js';
import { closeDatabasePool } from './config/database.js';
import { createApp } from './app.js';
import { isDemoModeEnabled } from './demo/demoAccounts.js';
import { createRealtimeServer, type RealtimeController } from './realtime/socket.js';
import { logger } from './utils/logger.js';

let realtime: RealtimeController | null = null;

const app = createApp({
  getConnectedClients: () => realtime?.getConnectedClients() ?? 0,
  broadcastStateUpdate: (affectedStaffIds?: DemoAccountId[]) => {
    realtime?.broadcastStateUpdate(affectedStaffIds);
  },
  disconnectSessionToken: (token: string, reason: string) => {
    realtime?.disconnectSessionToken(token, reason);
  },
});

const httpServer = http.createServer(app);
realtime = createRealtimeServer(httpServer);

httpServer.listen(env.PORT, env.HOST, () => {
  logger.info('Oddform centralized backend server started', {
    host: env.HOST,
    port: env.PORT,
    environment: env.NODE_ENV,
    demoMode: isDemoModeEnabled(),
  });
});

async function shutdown(signal: string): Promise<void> {
  logger.info('Shutting down server', { signal });
  realtime?.io.close();
  httpServer.close(async () => {
    await closeDatabasePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
