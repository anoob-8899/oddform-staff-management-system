import { z } from 'zod';

export const themePreferenceSchema = z.enum(['light', 'dark', 'system']);

export const desktopWindowActionSchema = z.enum([
  'minimize',
  'toggle-maximize',
  'restore-compact',
  'close',
]);

export const realtimeChannelSchema = z.enum(['staff', 'counters', 'sessions']);

export const demoAccountIdSchema = z.enum([
  'demo-admin',
  'demo-manager',
  'demo-staff-01',
  'demo-staff-02',
]);

export const demoLoginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const demoQuickLoginSchema = z.object({
  accountId: demoAccountIdSchema,
});

export const staffStatusUpdateSchema = z.object({
  availability: z.enum(['AVAILABLE', 'AWAY']),
});

const booleanEnvSchema = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      return normalized === 'true' || normalized === '1' || normalized === 'yes';
    }
    return false;
  });

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DEMO_MODE: booleanEnvSchema,
  DEMO_SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(72).default(12),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().min(1).default('127.0.0.1'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://localhost:5174,http://localhost:4174,http://127.0.0.1:5173,http://127.0.0.1:5174,http://127.0.0.1:4174')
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
