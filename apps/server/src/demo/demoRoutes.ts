import { Router, type Request } from 'express';
import type {
  AnalyticsFilterParams,
  CustomerInteractionRecord,
  DateFilterPreset,
  DemoAccountId,
  DemoAuthConfig,
  DemoCategoryConfig,
  DemoLoginResponse,
  DemoSessionResponse,
  ExcelExportType,
  InteractionSessionStatus,
  PurchaseStatus,
} from '@oddform/types';
import {
  cancelArrivalSchema,
  completeSessionSchema,
  demoAccountIdSchema,
  demoLoginSchema,
  demoQuickLoginSchema,
  registerArrivalSchema,
  staffStatusUpdateSchema,
  startSessionSchema,
  updateCategoriesSchema,
  updateFollowUpSchema,
  updateSessionPurposeSchema,
} from '@oddform/validation';
import { env } from '../config/env.js';
import { ApiError, validateBody } from '../middleware/index.js';
import {
  getQuickAccessAccounts,
  isDemoModeEnabled,
  isQuickLoginEnabled,
} from './demoAccounts.js';
import {
  requireAuth,
  requireDemoAccessKey,
  requireDemoMode,
  requireRole,
  type AuthenticatedRequest,
} from './authMiddleware.js';
import {
  demoStore,
  type CompleteSessionPayload,
  type StartSessionOptions,
} from './demoStore.js';
import { buildExcelWorkbook } from './excelExporter.js';

export interface DemoRouterDeps {
  getConnectedClients: () => number;
  broadcastStateUpdate: (affectedStaffIds?: DemoAccountId[]) => void;
  broadcastInteractionUpdate?: (
    eventType: 'CREATED' | 'UPDATED' | 'RESET',
    record?: CustomerInteractionRecord,
  ) => void;
  disconnectSessionToken: (token: string, reason: string) => void;
}

const VALID_DATE_PRESETS = new Set<DateFilterPreset>([
  'today',
  'yesterday',
  'last_7_days',
  'last_15_days',
  'last_30_days',
  'this_week',
  'this_month',
  'previous_month',
  'custom',
  'all',
]);

const VALID_EXPORT_TYPES = new Set<ExcelExportType>([
  'all',
  'filtered',
  'today',
  'daily',
  'weekly',
  'monthly',
  'staff',
  'custom',
  'complete',
]);

function parseOptionalNumber(val: unknown): number | undefined {
  if (typeof val !== 'string' || val.trim() === '') return undefined;
  const num = Number(val);
  return Number.isFinite(num) ? num : undefined;
}

function parseFilterQuery(req: Request): AnalyticsFilterParams {
  const q = req.query;
  const rawPreset = typeof q.datePreset === 'string' ? q.datePreset : undefined;
  const datePreset =
    rawPreset && VALID_DATE_PRESETS.has(rawPreset as DateFilterPreset)
      ? (rawPreset as DateFilterPreset)
      : undefined;

  const rawStaffId = typeof q.staffId === 'string' ? q.staffId : undefined;
  const staffId =
    rawStaffId && rawStaffId !== 'all' && demoAccountIdSchema.safeParse(rawStaffId).success
      ? (rawStaffId as DemoAccountId)
      : 'all';

  return {
    datePreset,
    startDate: typeof q.startDate === 'string' ? q.startDate : undefined,
    endDate: typeof q.endDate === 'string' ? q.endDate : undefined,
    staffId,
    counterId: typeof q.counterId === 'string' && q.counterId !== 'all' ? q.counterId : undefined,
    visitPurpose:
      typeof q.visitPurpose === 'string' && q.visitPurpose !== 'all' ? q.visitPurpose : undefined,
    serviceOutcome:
      typeof q.serviceOutcome === 'string' && q.serviceOutcome !== 'all'
        ? q.serviceOutcome
        : undefined,
    purchaseStatus:
      typeof q.purchaseStatus === 'string' && q.purchaseStatus !== 'all'
        ? (q.purchaseStatus as PurchaseStatus)
        : undefined,
    followUpStatus:
      typeof q.followUpStatus === 'string' && q.followUpStatus !== 'all'
        ? (q.followUpStatus as AnalyticsFilterParams['followUpStatus'])
        : undefined,
    status:
      typeof q.status === 'string' && q.status !== 'all'
        ? (q.status as InteractionSessionStatus)
        : undefined,
    minWaitSeconds: parseOptionalNumber(q.minWaitSeconds),
    maxWaitSeconds: parseOptionalNumber(q.maxWaitSeconds),
    minServiceSeconds: parseOptionalNumber(q.minServiceSeconds),
    maxServiceSeconds: parseOptionalNumber(q.maxServiceSeconds),
    minAmount: parseOptionalNumber(q.minAmount),
    maxAmount: parseOptionalNumber(q.maxAmount),
    search: typeof q.search === 'string' ? q.search : undefined,
  };
}

export function createDemoRouter(deps: DemoRouterDeps): Router {
  const router = Router();

  // Public config endpoint — exposes quick-access panel metadata ONLY when quick login is explicitly enabled
  router.get('/config', (_req, res) => {
    const demoMode = isDemoModeEnabled();
    const backend = demoStore.getPersistenceBackend();
    const persistenceNote =
      backend === 'postgres'
        ? 'Isolated demonstration dataset (30 days synthetic operational history) — persisted in isolated PostgreSQL demo storage.'
        : backend === 'disk'
          ? 'Isolated demonstration dataset (30 days synthetic operational history) — persisted locally across backend restarts.'
          : 'Isolated demonstration dataset (30 days synthetic operational history) — running in memory.';

    const payload: DemoAuthConfig = {
      demoMode,
      environment: env.NODE_ENV,
      persistenceNote,
      quickAccessAccounts: demoMode && isQuickLoginEnabled() ? getQuickAccessAccounts() : [],
    };
    res.status(200).json(payload);
  });

  // All remaining routes require explicit DEMO_MODE activation
  router.use(requireDemoMode);

  // Manual username/email + password authentication (scrypt hash verification)
  router.post(
    '/auth/login',
    requireDemoAccessKey,
    validateBody(demoLoginSchema),
    (req, res, next) => {
      try {
        const { email, password } = req.body as { email: string; password: string };
        const session = demoStore.authenticateWithPassword(email, password);
        deps.broadcastStateUpdate(
          session.user.role === 'STAFF' ? [session.user.id] : undefined,
        );
        const payload: DemoLoginResponse = {
          token: session.token,
          expiresAt: new Date(session.expiresAt).toISOString(),
          user: session.user,
          demoMode: true,
        };
        res.status(200).json(payload);
      } catch (error) {
        next(error);
      }
    },
  );

  // Quick-access demo login (uses the same server-side session & audit pipeline; disabled by default in production)
  router.post(
    '/auth/quick-login',
    requireDemoAccessKey,
    validateBody(demoQuickLoginSchema),
    (req, res, next) => {
      try {
        if (!isQuickLoginEnabled()) {
          throw new ApiError(
            403,
            'QUICK_LOGIN_DISABLED',
            'Quick-access login is disabled in this environment. Sign in using your username and password.',
          );
        }
        const { accountId } = req.body as { accountId: DemoAccountId };
        const session = demoStore.authenticateQuickAccess(accountId);
        deps.broadcastStateUpdate(
          session.user.role === 'STAFF' ? [session.user.id] : undefined,
        );
        const payload: DemoLoginResponse = {
          token: session.token,
          expiresAt: new Date(session.expiresAt).toISOString(),
          user: session.user,
          demoMode: true,
        };
        res.status(200).json(payload);
      } catch (error) {
        next(error);
      }
    },
  );

  // Current authenticated session validation
  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const payload: DemoSessionResponse = {
      user: req.authUser!,
      expiresAt: req.authExpiresAt!,
      demoMode: true,
    };
    res.status(200).json(payload);
  });

  // Logout & revoke token + disconnect sockets bound to that token
  router.post('/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    const token = req.authToken!;
    const revokedUser = demoStore.revokeSession(token);
    deps.disconnectSessionToken(token, 'Logged out');
    deps.broadcastStateUpdate(
      revokedUser?.role === 'STAFF' ? [revokedUser.id] : undefined,
    );
    res.status(200).json({ loggedOut: true });
  });

  // Shared operations workspace snapshot — restricted to ADMIN and MANAGER
  router.get(
    '/workspace',
    requireAuth,
    requireRole('ADMIN', 'MANAGER'),
    (_req, res) => {
      res.status(200).json(demoStore.getWorkspaceSnapshot());
    },
  );

  // Configurable visit purpose & outcome categories
  router.get('/categories', requireAuth, (_req, res) => {
    res.status(200).json(demoStore.getCategories());
  });

  router.put(
    '/admin/categories',
    requireAuth,
    requireRole('ADMIN'),
    validateBody(updateCategoriesSchema),
    (req: AuthenticatedRequest, res) => {
      const updated = demoStore.updateCategories(req.body as DemoCategoryConfig, req.authUser!);
      deps.broadcastStateUpdate(demoStore.getAllStaffIds());
      res.status(200).json(updated);
    },
  );

  // Administrator-only system configuration, accounts overview & security preview
  router.get(
    '/admin/system',
    requireAuth,
    requireRole('ADMIN'),
    (_req, res) => {
      res.status(200).json(demoStore.getAdminSystemInfo(deps.getConnectedClients()));
    },
  );

  // Administrator-only Reset Demo Data action
  router.post(
    '/admin/reset',
    requireAuth,
    requireRole('ADMIN'),
    (req: AuthenticatedRequest, res) => {
      const snapshot = demoStore.resetDemoData(req.authUser!);
      deps.broadcastStateUpdate(demoStore.getAllStaffIds());
      deps.broadcastInteractionUpdate?.('RESET');
      res.status(200).json(snapshot);
    },
  );

  // Staff personal workspace snapshot — strictly scoped to the authenticated staff member
  router.get(
    '/staff/me',
    requireAuth,
    requireRole('STAFF'),
    (req: AuthenticatedRequest, res) => {
      const snapshot = demoStore.getStaffPersonalSnapshot(req.authUser!.id);
      res.status(200).json(snapshot);
    },
  );

  // Staff detail lookup — prevents staff from reading another staff member's restricted info
  router.get('/staff/:staffId', requireAuth, (req: AuthenticatedRequest, res, next) => {
    const parsedId = demoAccountIdSchema.safeParse(req.params.staffId);
    if (!parsedId.success) {
      next(new ApiError(400, 'INVALID_STAFF_ID', 'Invalid staff identifier'));
      return;
    }

    const targetId = parsedId.data;
    const caller = req.authUser!;

    if (caller.role === 'STAFF' && caller.id !== targetId) {
      next(
        new ApiError(
          403,
          'FORBIDDEN_STAFF_ACCESS',
          'Staff accounts cannot access other staff members restricted information',
        ),
      );
      return;
    }

    const member = demoStore.getStaffMember(targetId);
    if (!member) {
      next(new ApiError(404, 'STAFF_NOT_FOUND', 'Staff member not found'));
      return;
    }

    res.status(200).json(member);
  });

  // Register a customer arrival into waiting queue (accurate waiting time tracking)
  router.post(
    '/staff/arrival',
    requireAuth,
    requireRole('ADMIN', 'MANAGER', 'STAFF'),
    validateBody(registerArrivalSchema),
    (req: AuthenticatedRequest, res, next) => {
      try {
        const body = req.body as { visitPurpose?: string; preferredCounterId?: string };
        const record = demoStore.registerCustomerArrival(req.authUser!, body);
        deps.broadcastStateUpdate(demoStore.getAllStaffIds());
        deps.broadcastInteractionUpdate?.('CREATED', record);
        res.status(201).json(record);
      } catch (error) {
        next(error);
      }
    },
  );

  // Cancel / mark waiting customer as Customer Left
  router.post(
    '/staff/arrival/:visitId/cancel',
    requireAuth,
    requireRole('ADMIN', 'MANAGER', 'STAFF'),
    (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = cancelArrivalSchema.safeParse(req.body);
        const reason = parsed.success && parsed.data?.reason ? parsed.data.reason : 'CUSTOMER_LEFT';
        const remarks = parsed.success ? parsed.data?.remarks : undefined;
        const visitId = String(req.params.visitId);
        const record = demoStore.cancelWaitingArrival(visitId, req.authUser!, reason, remarks);
        deps.broadcastStateUpdate(demoStore.getAllStaffIds());
        deps.broadcastInteractionUpdate?.('UPDATED', record);
        res.status(200).json(record);
      } catch (error) {
        next(error);
      }
    },
  );

  // Start customer session (Available -> Busy)
  router.post(
    '/staff/session/start',
    requireAuth,
    requireRole('STAFF'),
    (req: AuthenticatedRequest, res, next) => {
      try {
        const staffId = req.authUser!.id;
        const parsed = startSessionSchema.safeParse(req.body);
        const opts: StartSessionOptions = parsed.success && parsed.data ? parsed.data : {};
        const result = demoStore.startCustomerSession(staffId, opts);
        deps.broadcastStateUpdate(demoStore.getAllStaffIds());
        deps.broadcastInteractionUpdate?.(opts.visitId ? 'UPDATED' : 'CREATED', result.interaction);
        res.status(200).json(demoStore.getStaffPersonalSnapshot(staffId));
      } catch (error) {
        next(error);
      }
    },
  );

  // Update visit purpose while attending a customer
  router.patch(
    '/staff/session/purpose',
    requireAuth,
    requireRole('STAFF'),
    validateBody(updateSessionPurposeSchema),
    (req: AuthenticatedRequest, res, next) => {
      try {
        const staffId = req.authUser!.id;
        const { visitPurpose } = req.body as { visitPurpose: string };
        const updated = demoStore.updateActiveSessionPurpose(staffId, visitPurpose);
        deps.broadcastStateUpdate([staffId]);
        deps.broadcastInteractionUpdate?.('UPDATED', updated);
        res.status(200).json(demoStore.getStaffPersonalSnapshot(staffId));
      } catch (error) {
        next(error);
      }
    },
  );

  // Complete active customer session (Busy -> Available, record outcome/sale/follow-up/remarks)
  router.post(
    '/staff/session/complete',
    requireAuth,
    requireRole('STAFF'),
    (req: AuthenticatedRequest, res, next) => {
      try {
        const staffId = req.authUser!.id;
        const parsed = completeSessionSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid session completion details');
        }
        const payload: CompleteSessionPayload = parsed.data ?? {};
        const result = demoStore.completeCustomerSession(staffId, payload);
        deps.broadcastStateUpdate([staffId]);
        deps.broadcastInteractionUpdate?.('UPDATED', result.interaction);
        res.status(200).json({
          snapshot: demoStore.getStaffPersonalSnapshot(staffId),
          completedSession: {
            visitId: result.interaction.visitId,
            tokenNumber: result.tokenNumber,
            durationSeconds: result.durationSeconds,
            outcome: result.interaction.serviceOutcome,
            purchaseAmount: result.interaction.purchaseAmount,
          },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  // Update follow-up completion status
  router.patch(
    '/interactions/:visitId/follow-up',
    requireAuth,
    requireRole('ADMIN', 'MANAGER', 'STAFF'),
    validateBody(updateFollowUpSchema),
    (req: AuthenticatedRequest, res, next) => {
      try {
        const { followUpCompleted, remarks } = req.body as {
          followUpCompleted: boolean;
          remarks?: string;
        };
        const visitId = String(req.params.visitId);
        const updated = demoStore.updateFollowUp(
          visitId,
          followUpCompleted,
          remarks,
          req.authUser!,
        );
        deps.broadcastStateUpdate(updated.staffId ? [updated.staffId] : undefined);
        deps.broadcastInteractionUpdate?.('UPDATED', updated);
        res.status(200).json(updated);
      } catch (error) {
        next(error);
      }
    },
  );

  // Update staff availability between AVAILABLE and AWAY (blocked while BUSY in active session)
  router.patch(
    '/staff/status',
    requireAuth,
    requireRole('STAFF'),
    validateBody(staffStatusUpdateSchema),
    (req: AuthenticatedRequest, res, next) => {
      try {
        const staffId = req.authUser!.id;
        const { availability } = req.body as { availability: 'AVAILABLE' | 'AWAY' };
        demoStore.updateStaffAvailability(staffId, availability);
        deps.broadcastStateUpdate([staffId]);
        res.status(200).json(demoStore.getStaffPersonalSnapshot(staffId));
      } catch (error) {
        next(error);
      }
    },
  );

  // Real-time Customer Activity & Reports table query (RBAC enforced: STAFF only sees own records)
  router.get(
    '/interactions',
    requireAuth,
    requireRole('ADMIN', 'MANAGER', 'STAFF'),
    (req: AuthenticatedRequest, res) => {
      const filters = parseFilterQuery(req);
      const page = parseOptionalNumber(req.query.page) ?? 1;
      const pageSize = parseOptionalNumber(req.query.pageSize) ?? 25;
      const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'createdAt';
      const sortDir = req.query.sortDir === 'asc' ? 'asc' : 'desc';
      const enforceStaffId = req.authUser!.role === 'STAFF' ? req.authUser!.id : undefined;

      const result = demoStore.queryInteractions(filters, {
        page,
        pageSize,
        sortBy,
        sortDir,
        enforceStaffId,
      });
      res.status(200).json(result);
    },
  );

  // Dynamic Analytics, Staff Performance Comparison, 12 BI Charts & Insights (RBAC enforced)
  router.get(
    '/analytics',
    requireAuth,
    requireRole('ADMIN', 'MANAGER', 'STAFF'),
    (req: AuthenticatedRequest, res) => {
      const filters = parseFilterQuery(req);
      const enforceStaffId = req.authUser!.role === 'STAFF' ? req.authUser!.id : undefined;
      const dashboard = demoStore.getAnalyticsDashboard(filters, enforceStaffId);
      res.status(200).json(dashboard);
    },
  );

  // Genuine Microsoft Excel (.xlsx) Workbook Export (RBAC strictly enforced on backend)
  router.get(
    '/exports/excel',
    requireAuth,
    requireRole('ADMIN', 'MANAGER', 'STAFF'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const user = req.authUser!;
        const rawType = typeof req.query.type === 'string' ? req.query.type : 'filtered';
        const exportType: ExcelExportType = VALID_EXPORT_TYPES.has(rawType as ExcelExportType)
          ? (rawType as ExcelExportType)
          : 'filtered';

        // Staff may ONLY export their own personal report — never company-wide reports
        if (user.role === 'STAFF' && exportType !== 'staff' && exportType !== 'filtered') {
          throw new ApiError(
            403,
            'FORBIDDEN_EXPORT',
            'Staff accounts are restricted to personal activity exports only',
          );
        }

        const filters = parseFilterQuery(req);

        // Apply export-type date presets cleanly
        if (exportType === 'all') {
          filters.datePreset = 'all';
        } else if (exportType === 'today' || exportType === 'daily') {
          filters.datePreset = 'today';
        } else if (exportType === 'weekly') {
          filters.datePreset = 'last_7_days';
        } else if (exportType === 'monthly') {
          filters.datePreset = 'last_30_days';
        } else if (exportType === 'complete' && !filters.datePreset) {
          filters.datePreset = 'last_30_days';
        }

        const enforceStaffId = user.role === 'STAFF' ? user.id : undefined;
        const { records, activities, analytics } = demoStore.getFilteredInteractionsForExport(
          filters,
          enforceStaffId,
        );

        const result = await buildExcelWorkbook({
          exportType,
          user,
          filters,
          records,
          activities,
          analytics,
        });

        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
        res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
        res.setHeader('X-Export-Filename', result.filename);
        res.setHeader('X-Export-Record-Count', String(result.recordCount));
        res.status(200).send(result.buffer);
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
