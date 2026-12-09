import http from 'node:http';
import { env } from './config/env.js';
import { closeDatabasePool } from './config/database.js';
import { createApp } from './app.js';
import { createRealtimeServer } from './realtime/socket.js';
import { logger } from './utils/logger.js';

let connectedClientsCount = 0;

const app = createApp({
  getConnectedClients: () => connectedClientsCount,
});

const httpServer = http.createServer(app);
const io = createRealtimeServer(httpServer);

io.on('connection', (socket) => {
  connectedClientsCount = io.engine.clientsCount;
  socket.on('disconnect', () => {
    connectedClientsCount = io.engine.clientsCount;
  });
});

httpServer.listen(env.PORT, env.HOST, () => {
  logger.info('Oddform centralized backend server started', {
    host: env.HOST,
    port: env.PORT,
    environment: env.NODE_ENV,
  });
});

async function shutdown(signal: string): Promise<void> {
  logger.info('Shutting down server', { signal });
  io.close();
  httpServer.close(async () => {
    await closeDatabasePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
