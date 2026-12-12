import { z } from 'zod';

export const themePreferenceSchema = z.enum(['light', 'dark', 'system']);

export const desktopWindowActionSchema = z.enum([
  'minimize',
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
  email: z.string().trim().min(1, 'Please enter your username or email address'),
  password: z.string().min(1, 'Password is required'),
});

export const demoQuickLoginSchema = z.object({
  accountId: demoAccountIdSchema,
});

export const staffStatusUpdateSchema = z.object({
  availability: z.enum(['AVAILABLE', 'AWAY']),
});

export const registerArrivalSchema = z.object({
  visitPurpose: z.string().trim().min(1).max(80).default('General Enquiry'),
  preferredCounterId: z.string().trim().max(40).optional(),
});

export const startSessionSchema = z
  .object({
    visitId: z.string().trim().min(1).max(64).optional(),
    visitPurpose: z.string().trim().min(1).max(80).optional(),
  })
  .optional();

export const updateSessionPurposeSchema = z.object({
  visitPurpose: z.string().trim().min(1).max(80),
});

export const completeSessionSchema = z
  .object({
    visitPurpose: z.string().trim().min(1).max(80).optional(),
    serviceOutcome: z.string().trim().min(1).max(80).default('Service Completed'),
    purchaseAmount: z.number().min(0).max(10_000_000).nullable().optional(),
    unsuccessfulSaleReason: z.string().trim().max(120).nullable().optional(),
    followUpRequired: z.boolean().optional(),
    followUpDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Follow-up date must be YYYY-MM-DD')
      .nullable()
      .optional(),
    remarks: z.string().trim().max(400).optional(),
  })
  .optional();

export const cancelArrivalSchema = z
  .object({
    reason: z.enum(['CUSTOMER_LEFT', 'CANCELLED']).default('CUSTOMER_LEFT'),
    remarks: z.string().trim().max(240).optional(),
  })
  .optional();

export const updateCategoriesSchema = z.object({
  visitPurposes: z.array(z.string().trim().min(1).max(80)).min(1).max(30),
  serviceOutcomes: z.array(z.string().trim().min(1).max(80)).min(1).max(30),
  unsuccessfulSaleReasons: z.array(z.string().trim().min(1).max(120)).min(1).max(30),
});

export const updateFollowUpSchema = z.object({
  followUpCompleted: z.boolean(),
  remarks: z.string().trim().max(400).optional(),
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

const optionalBooleanEnvSchema = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === '') return undefined;
      return normalized === 'true' || normalized === '1' || normalized === 'yes';
    }
    return undefined;
  });

export const serverEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DEMO_MODE: booleanEnvSchema,
    DEMO_HOSTED_ENABLED: booleanEnvSchema,
    DEMO_QUICK_LOGIN_ENABLED: optionalBooleanEnvSchema,
    DEMO_ACCESS_KEY: z.string().trim().min(1).optional(),
    DEMO_DATA_DIR: z.string().trim().min(1).optional(),
    DEMO_SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(72).default(12),
    AUTH_SECRET: z.string().trim().min(16).optional(),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    HOST: z.string().min(1).optional(),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    CORS_ALLOWED_ORIGINS: z
      .string()
      .default(
        'http://localhost:5173,http://localhost:5174,http://localhost:4174,http://127.0.0.1:5173,http://127.0.0.1:5174,http://127.0.0.1:4174',
      ),
    CORS_ORIGINS: z.string().optional(),
    DATABASE_URL: z.string().optional(),
    PGHOST: z.string().optional(),
    PGPORT: z.coerce.number().int().min(1).max(65535).default(5432),
    PGDATABASE: z.string().optional(),
    PGUSER: z.string().optional(),
    PGPASSWORD: z.string().optional(),
    PGSSLMODE: z.enum(['disable', 'require', 'prefer']).optional(),
    PGPOOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    PGPOOL_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30000),
    PGPOOL_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(500).default(5000),
  })
  .transform((data) => {
    const parseOrigins = (raw?: string): string[] =>
      (raw ?? '')
        .split(',')
        .map((origin) => origin.trim().replace(/\/+$/, ''))
        .filter(Boolean);

    const combinedOrigins = Array.from(
      new Set([
        ...parseOrigins(data.CORS_ALLOWED_ORIGINS),
        ...parseOrigins(data.CORS_ORIGINS),
      ]),
    );

    const resolvedHost =
      data.HOST ?? (data.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');

    const resolvedSslMode =
      data.PGSSLMODE ?? (data.NODE_ENV === 'production' ? 'prefer' : 'disable');

    return {
      ...data,
      HOST: resolvedHost,
      PGSSLMODE: resolvedSslMode,
      CORS_ALLOWED_ORIGINS: combinedOrigins,
    };
  });

export type ValidatedServerEnv = z.infer<typeof serverEnvSchema>;
