import { Router } from 'express';
import type {
  DemoAccountId,
  DemoAuthConfig,
  DemoLoginResponse,
  DemoSessionResponse,
} from '@oddform/types';
import {
  demoAccountIdSchema,
  demoLoginSchema,
  demoQuickLoginSchema,
  staffStatusUpdateSchema,
} from '@oddform/validation';
import { env } from '../config/env.js';
import { ApiError, validateBody } from '../middleware/index.js';
import { getQuickAccessAccounts, isDemoModeEnabled } from './demoAccounts.js';
import {
  requireAuth,
  requireDemoMode,
  requireRole,
  type AuthenticatedRequest,
} from './authMiddleware.js';
import { demoStore } from './demoStore.js';

export interface DemoRouterDeps {
  getConnectedClients: () => number;
  broadcastStateUpdate: (affectedStaffIds?: DemoAccountId[]) => void;
  disconnectSessionToken: (token: string, reason: string) => void;
}

export function createDemoRouter(deps: DemoRouterDeps): Router {
  const router = Router();

  // Public config endpoint — exposes quick-access panel metadata ONLY when DEMO_MODE is active in non-production
  router.get('/config', (_req, res) => {
    const demoMode = isDemoModeEnabled();
    const payload: DemoAuthConfig = {
      demoMode,
      environment: env.NODE_ENV,
      persistenceNote:
        'In-memory demonstration store — operational state resets when the backend restarts.',
      quickAccessAccounts: demoMode ? getQuickAccessAccounts() : [],
    };
    res.status(200).json(payload);
  });

  // All remaining routes require explicit DEMO_MODE activation
  router.use(requireDemoMode);

  // Manual email + password authentication (scrypt hash verification)
  router.post('/auth/login', validateBody(demoLoginSchema), (req, res, next) => {
    try {
      const { email, password } = req.body as { email: string; password: string };
      const session = demoStore.authenticateWithPassword(email, password);
      deps.broadcastStateUpdate();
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
  });

  // Quick-access demo login (uses the same server-side session & audit pipeline; disabled in production)
  router.post('/auth/quick-login', validateBody(demoQuickLoginSchema), (req, res, next) => {
    try {
      const { accountId } = req.body as { accountId: DemoAccountId };
      const session = demoStore.authenticateQuickAccess(accountId);
      deps.broadcastStateUpdate();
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
  });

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
    demoStore.revokeSession(token);
    deps.disconnectSessionToken(token, 'Logged out');
    deps.broadcastStateUpdate();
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

  // Start customer session (Available -> Busy)
  router.post(
    '/staff/session/start',
    requireAuth,
    requireRole('STAFF'),
    (req: AuthenticatedRequest, res, next) => {
      try {
        const staffId = req.authUser!.id;
        demoStore.startCustomerSession(staffId);
        deps.broadcastStateUpdate([staffId]);
        res.status(200).json(demoStore.getStaffPersonalSnapshot(staffId));
      } catch (error) {
        next(error);
      }
    },
  );

  // Complete active customer session (Busy -> Available, record duration, increment count once)
  router.post(
    '/staff/session/complete',
    requireAuth,
    requireRole('STAFF'),
    (req: AuthenticatedRequest, res, next) => {
      try {
        const staffId = req.authUser!.id;
        const result = demoStore.completeCustomerSession(staffId);
        deps.broadcastStateUpdate([staffId]);
        res.status(200).json({
          snapshot: demoStore.getStaffPersonalSnapshot(staffId),
          completedSession: {
            tokenNumber: result.tokenNumber,
            durationSeconds: result.durationSeconds,
          },
        });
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

  return router;
}
