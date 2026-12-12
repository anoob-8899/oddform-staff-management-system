import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import type {
  DemoAccountId,
  DemoUser,
  RealtimeClientToServerEvents,
  RealtimeServerToClientEvents,
} from '@oddform/types';
import { realtimeChannelSchema } from '@oddform/validation';
import { env } from '../config/env.js';
import { isDemoModeEnabled } from '../demo/demoAccounts.js';
import { demoStore } from '../demo/demoStore.js';
import { logger } from '../utils/logger.js';

interface SocketData {
  user: DemoUser;
  token: string;
}

export type RealtimeServer = SocketIOServer<
  RealtimeClientToServerEvents,
  RealtimeServerToClientEvents,
  Record<string, never>,
  SocketData
>;

export interface RealtimeController {
  io: RealtimeServer;
  broadcastStateUpdate: (affectedStaffIds?: DemoAccountId[]) => void;
  broadcastInteractionUpdate: (
    eventType: 'CREATED' | 'UPDATED' | 'RESET',
    record?: import('@oddform/types').CustomerInteractionRecord,
  ) => void;
  disconnectSessionToken: (token: string, reason: string) => void;
  getConnectedClients: () => number;
}

const CAPACITOR_MOBILE_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
]);

export function isOriginAllowed(origin: string | undefined): boolean {
  // Allow same-origin / non-browser requests, packaged Electron file:// renderer, and Capacitor Android WebView
  if (
    !origin ||
    origin === 'null' ||
    origin.startsWith('file://') ||
    CAPACITOR_MOBILE_ORIGINS.has(origin)
  ) {
    return true;
  }
  return env.CORS_ALLOWED_ORIGINS.includes(origin);
}

export function createRealtimeServer(httpServer: HttpServer): RealtimeController {
  const io: RealtimeServer = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed by CORS'));
        }
      },
      credentials: true,
    },
  });

  // Authenticate every Socket.IO connection via bearer session token
  io.use((socket, next) => {
    if (!isDemoModeEnabled()) {
      next(new Error('DEMO_MODE_DISABLED'));
      return;
    }

    const rawAuth = socket.handshake.auth as { token?: unknown } | undefined;
    const token = typeof rawAuth?.token === 'string' ? rawAuth.token.trim() : '';

    if (!token) {
      logger.warn('Rejected unauthenticated Socket.IO connection', {
        socketId: socket.id,
      });
      next(new Error('UNAUTHORIZED'));
      return;
    }

    const session = demoStore.validateSession(token);
    if (!session) {
      logger.warn('Rejected Socket.IO connection with invalid session token', {
        socketId: socket.id,
      });
      next(new Error('SESSION_INVALID'));
      return;
    }

    socket.data.user = session.user;
    socket.data.token = token;
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    void socket.join(`role:${user.role}`);
    void socket.join(`user:${user.id}`);

    logger.info('Authenticated realtime client connected', {
      socketId: socket.id,
      userId: user.id,
      role: user.role,
      totalClients: io.engine.clientsCount,
    });

    socket.emit('system:connected', {
      socketId: socket.id,
      serverTime: new Date().toISOString(),
      userId: user.id,
      role: user.role,
    });

    // Immediately push role-scoped initial state on connect
    if (user.role === 'ADMIN' || user.role === 'MANAGER') {
      socket.emit('demo:state-updated', demoStore.getWorkspaceSnapshot());
    } else if (user.role === 'STAFF') {
      socket.emit('demo:staff-updated', demoStore.getStaffPersonalSnapshot(user.id));
    }

    socket.on('system:ping', (ack) => {
      if (typeof ack === 'function') {
        ack({ pong: true, serverTime: new Date().toISOString() });
      }
    });

    socket.on('channel:subscribe', (rawChannel) => {
      const parsed = realtimeChannelSchema.safeParse(rawChannel);
      if (!parsed.success) {
        logger.warn('Rejected invalid realtime channel subscription', {
          socketId: socket.id,
        });
        return;
      }

      const channel = parsed.data;
      // Staff may not subscribe to global staff/counter broadcast channels
      if (user.role === 'STAFF') {
        return;
      }

      void socket.join(`channel:${channel}`);
      if (channel === 'staff') {
        socket.emit('staff:status-channel-ready', {
          channel,
          note: 'Phase 1.2 demonstration realtime staff channel active',
        });
      } else if (channel === 'counters') {
        socket.emit('counter:status-channel-ready', {
          channel,
          note: 'Phase 1.2 demonstration realtime counter channel active',
        });
      }
    });

    socket.on('disconnect', (reason) => {
      logger.info('Realtime client disconnected', {
        socketId: socket.id,
        userId: user.id,
        role: user.role,
        reason,
        totalClients: io.engine.clientsCount,
      });
    });
  });

  const broadcastStateUpdate = (affectedStaffIds?: DemoAccountId[]): void => {
    const workspaceSnapshot = demoStore.getWorkspaceSnapshot();
    io.to('role:ADMIN').to('role:MANAGER').emit('demo:state-updated', workspaceSnapshot);

    const staffIds = affectedStaffIds ?? [];
    for (const staffId of staffIds) {
      try {
        const personalSnapshot = demoStore.getStaffPersonalSnapshot(staffId);
        io.to(`user:${staffId}`).emit('demo:staff-updated', personalSnapshot);
      } catch (err) {
        logger.warn('Skipped personal broadcast for unknown staff id', {
          staffId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  };

  const broadcastInteractionUpdate = (
    eventType: 'CREATED' | 'UPDATED' | 'RESET',
    record?: import('@oddform/types').CustomerInteractionRecord,
  ): void => {
    const payload = {
      eventType,
      record,
      serverTime: new Date().toISOString(),
    };
    io.to('role:ADMIN').to('role:MANAGER').emit('demo:interaction-updated', payload);
    if (record?.staffId) {
      io.to(`user:${record.staffId}`).emit('demo:interaction-updated', payload);
    } else if (eventType === 'RESET') {
      io.to('role:STAFF').emit('demo:interaction-updated', payload);
    }
  };

  const disconnectSessionToken = (token: string, reason: string): void => {
    for (const socket of io.sockets.sockets.values()) {
      if (socket.data.token === token) {
        socket.emit('demo:session-invalidated', { reason });
        socket.disconnect(true);
      }
    }
  };

  return {
    io,
    broadcastStateUpdate,
    broadcastInteractionUpdate,
    disconnectSessionToken,
    getConnectedClients: () => io.engine.clientsCount,
  };
}
