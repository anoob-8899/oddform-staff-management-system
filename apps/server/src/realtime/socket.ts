import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import type {
  RealtimeClientToServerEvents,
  RealtimeServerToClientEvents,
} from '@oddform/types';
import { realtimeChannelSchema } from '@oddform/validation';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export type RealtimeServer = SocketIOServer<
  RealtimeClientToServerEvents,
  RealtimeServerToClientEvents
>;

export function createRealtimeServer(httpServer: HttpServer): RealtimeServer {
  const io: RealtimeServer = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CORS_ALLOWED_ORIGINS,
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    logger.info('Realtime client connected', {
      socketId: socket.id,
      totalClients: io.engine.clientsCount,
    });

    socket.emit('system:connected', {
      socketId: socket.id,
      serverTime: new Date().toISOString(),
    });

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
      void socket.join(`channel:${channel}`);
      logger.debug('Client subscribed to realtime channel', {
        socketId: socket.id,
        channel,
      });

      if (channel === 'staff') {
        socket.emit('staff:status-channel-ready', {
          channel,
          note: 'Phase One realtime staff channel ready (business events pending Phase Two)',
        });
      } else if (channel === 'counters') {
        socket.emit('counter:status-channel-ready', {
          channel,
          note: 'Phase One realtime counter channel ready (business events pending Phase Two)',
        });
      }
    });

    socket.on('disconnect', (reason) => {
      logger.info('Realtime client disconnected', {
        socketId: socket.id,
        reason,
        totalClients: io.engine.clientsCount,
      });
    });
  });

  return io;
}
