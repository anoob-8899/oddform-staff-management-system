import { Pool, type PoolConfig } from 'pg';
import type { DatabaseConnectionStatus } from '@oddform/types';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let pool: Pool | null = null;

function isDatabaseConfigured(): boolean {
  if (env.DATABASE_URL && env.DATABASE_URL.trim().length > 0 && !env.DATABASE_URL.includes('CHANGE_ME')) {
    return true;
  }
  return Boolean(
    env.PGHOST &&
      env.PGDATABASE &&
      env.PGUSER &&
      env.PGPASSWORD &&
      env.PGPASSWORD !== 'CHANGE_ME',
  );
}

function createPoolConfig(): PoolConfig {
  const ssl =
    env.PGSSLMODE === 'require'
      ? { rejectUnauthorized: true }
      : env.PGSSLMODE === 'prefer'
        ? { rejectUnauthorized: false }
        : false;

  if (
    env.DATABASE_URL &&
    env.DATABASE_URL.trim().length > 0 &&
    !env.DATABASE_URL.includes('CHANGE_ME')
  ) {
    return {
      connectionString: env.DATABASE_URL,
      ssl,
      max: env.PGPOOL_MAX,
      idleTimeoutMillis: env.PGPOOL_IDLE_TIMEOUT_MS,
      connectionTimeoutMillis: env.PGPOOL_CONNECTION_TIMEOUT_MS,
    };
  }

  return {
    host: env.PGHOST,
    port: env.PGPORT,
    database: env.PGDATABASE,
    user: env.PGUSER,
    password: env.PGPASSWORD,
    ssl,
    max: env.PGPOOL_MAX,
    idleTimeoutMillis: env.PGPOOL_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: env.PGPOOL_CONNECTION_TIMEOUT_MS,
  };
}

/**
 * Lazily initializes the centralized PostgreSQL pool.
 * No business-specific schemas or migrations are created in Phase One.
 */
export function getDatabasePool(): Pool | null {
  if (!isDatabaseConfigured()) {
    return null;
  }
  if (!pool) {
    pool = new Pool(createPoolConfig());
    pool.on('error', (error) => {
      logger.error('Unexpected PostgreSQL pool error', {
        error: error.message,
      });
    });
  }
  return pool;
}

export async function checkDatabaseHealth(): Promise<{
  status: DatabaseConnectionStatus;
  configured: boolean;
  latencyMs: number | null;
}> {
  const configured = isDatabaseConfigured();
  if (!configured) {
    return {
      status: 'unconfigured',
      configured: false,
      latencyMs: null,
    };
  }

  const dbPool = getDatabasePool();
  if (!dbPool) {
    return {
      status: 'unconfigured',
      configured: false,
      latencyMs: null,
    };
  }

  const startedAt = Date.now();
  try {
    await dbPool.query('SELECT 1');
    return {
      status: 'connected',
      configured: true,
      latencyMs: Date.now() - startedAt,
    };
  } catch (error) {
    logger.warn('PostgreSQL connectivity check failed', {
      error: error instanceof Error ? error.message : 'Unknown database error',
    });
    return {
      status: 'unreachable',
      configured: true,
      latencyMs: null,
    };
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
