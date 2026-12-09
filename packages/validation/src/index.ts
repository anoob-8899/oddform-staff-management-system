import { z } from 'zod';

export const themePreferenceSchema = z.enum(['light', 'dark', 'system']);

export const desktopWindowActionSchema = z.enum([
  'minimize',
  'toggle-maximize',
  'restore-compact',
  'close',
]);

export const realtimeChannelSchema = z.enum(['staff', 'counters', 'sessions']);

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().min(1).default('127.0.0.1'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://localhost:5174,http://localhost:4174')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  DATABASE_URL: z.string().optional(),
  PGHOST: z.string().optional(),
  PGPORT: z.coerce.number().int().min(1).max(65535).default(5432),
  PGDATABASE: z.string().optional(),
  PGUSER: z.string().optional(),
  PGPASSWORD: z.string().optional(),
  PGSSLMODE: z.enum(['disable', 'require', 'prefer']).default('disable'),
  PGPOOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  PGPOOL_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30000),
  PGPOOL_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(500).default(5000),
});

export type ValidatedServerEnv = z.infer<typeof serverEnvSchema>;
