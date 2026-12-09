import crypto from 'node:crypto';
import type {
  ActiveCustomerSession,
  DemoAccountId,
  DemoAdminSystemInfo,
  DemoCounterState,
  DemoHistoryEntry,
  DemoStaffMemberState,
  DemoStaffPersonalSnapshot,
  DemoSummaryMetrics,
  DemoUser,
  DemoWorkspaceSnapshot,
  UserRole,
} from '@oddform/types';
import { env } from '../config/env.js';
import { ApiError } from '../middleware/index.js';
import {
  findDemoAccountByEmail,
  findDemoAccountById,
  listDemoAccountsForAdmin,
  verifyDemoPassword,
} from './demoAccounts.js';

export interface DemoAuthSession {
  token: string;
  user: DemoUser;
  createdAt: number;
  expiresAt: number;
}

const MAX_HISTORY_ENTRIES = 100;

/**
 * Isolated in-memory demonstration data store for Phase 1.2.
 * NOTE: Demonstration state resets when the backend server restarts or when
 * an Administrator invokes the Reset Demo Data action.
 * Production PostgreSQL business schemas are intentionally not initialized in this phase.
 */
class DemoStore {
  private sessions = new Map<string, DemoAuthSession>();
  private staffMap = new Map<DemoAccountId, DemoStaffMemberState>();
  private counterMap = new Map<string, DemoCounterState>();
  private history: DemoHistoryEntry[] = [];
  private tokenSequence = 100;
  private resetCount = 0;
  private lastResetAt = new Date().toISOString();

  constructor() {
    this.seedOperationalState();
  }

  private seedOperationalState(actor?: DemoUser): void {
    const now = new Date().toISOString();
    this.staffMap.clear();
    this.counterMap.clear();
    this.tokenSequence = 100;

    const staff01: DemoStaffMemberState = {
      id: 'demo-staff-01',
      name: 'Demo Staff 01',
      email: 'staff01@oddform.demo',
      staffCode: 'STF-01',
      role: 'STAFF',
      counterId: 'counter-01',
      counterLabel: 'Counter 01',
      availability: 'AVAILABLE',
      activeSession: null,
      completedToday: 6,
      totalDurationSeconds: 1380,
      averageDurationSeconds: 230,
      lastUpdatedAt: now,
    };

    const staff02: DemoStaffMemberState = {
      id: 'demo-staff-02',
      name: 'Demo Staff 02',
      email: 'staff02@oddform.demo',
      staffCode: 'STF-02',
      role: 'STAFF',
      counterId: 'counter-02',
      counterLabel: 'Counter 02',
      availability: 'AVAILABLE',
      activeSession: null,
      completedToday: 4,
      totalDurationSeconds: 860,
      averageDurationSeconds: 215,
      lastUpdatedAt: now,
    };

    this.staffMap.set(staff01.id, staff01);
    this.staffMap.set(staff02.id, staff02);

    this.counterMap.set('counter-01', {
      id: 'counter-01',
      label: 'Counter 01',
      assignedStaffId: 'demo-staff-01',
      assignedStaffName: 'Demo Staff 01',
      status: 'OPEN',
      activeSession: null,
      servedToday: 6,
      lastUpdatedAt: now,
    });

    this.counterMap.set('counter-02', {
      id: 'counter-02',
      label: 'Counter 02',
      assignedStaffId: 'demo-staff-02',
      assignedStaffName: 'Demo Staff 02',
      status: 'OPEN',
      activeSession: null,
      servedToday: 4,
      lastUpdatedAt: now,
    });

    const tenMinsAgo = new Date(Date.now() - 10 * 60_000).toISOString();
    const sixMinsAgo = new Date(Date.now() - 6 * 60_000).toISOString();

    this.history = [
      {
        id: crypto.randomUUID(),
        type: 'SESSION_COMPLETED',
        staffId: 'demo-staff-02',
        staffName: 'Demo Staff 02',
        counterId: 'counter-02',
        counterLabel: 'Counter 02',
        tokenNumber: 'A-100',
        durationSeconds: 205,
        message: 'Demo Staff 02 completed customer session Token #A-100 (03:25)',
        actorName: 'Demo Staff 02',
        actorRole: 'STAFF',
        timestamp: sixMinsAgo,
      },
      {
        id: crypto.randomUUID(),
        type: 'SESSION_COMPLETED',
        staffId: 'demo-staff-01',
        staffName: 'Demo Staff 01',
        counterId: 'counter-01',
        counterLabel: 'Counter 01',
        tokenNumber: 'A-099',
        durationSeconds: 240,
        message: 'Demo Staff 01 completed customer session Token #A-099 (04:00)',
        actorName: 'Demo Staff 01',
        actorRole: 'STAFF',
        timestamp: tenMinsAgo,
      },
    ];

    if (actor) {
      this.appendHistory({
        type: 'SYSTEM_RESET',
        message: `${actor.name} reset the demonstration environment to its initial seeded state`,
        actorName: actor.name,
        actorRole: actor.role,
      });
    }

    this.lastResetAt = now;
  }

  private appendHistory(
    entry: Omit<DemoHistoryEntry, 'id' | 'timestamp'>,
  ): DemoHistoryEntry {
    const fullEntry: DemoHistoryEntry = {
      ...entry,
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
    };
    this.history.unshift(fullEntry);
    if (this.history.length > MAX_HISTORY_ENTRIES) {
      this.history.length = MAX_HISTORY_ENTRIES;
    }
    return fullEntry;
  }

  private issueSession(user: DemoUser): DemoAuthSession {
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const expiresAt = now + env.DEMO_SESSION_TTL_HOURS * 60 * 60 * 1000;
    const session: DemoAuthSession = {
      token,
      user: { ...user },
      createdAt: now,
      expiresAt,
    };
    this.sessions.set(token, session);
    this.appendHistory({
      type: 'USER_LOGIN',
      staffId: user.role === 'STAFF' ? user.id : undefined,
      staffName: user.role === 'STAFF' ? user.name : undefined,
      counterId: user.assignedCounterId,
      counterLabel: user.assignedCounterLabel,
      message: `${user.name} (${user.role}) signed in to demonstration workspace`,
      actorName: user.name,
      actorRole: user.role,
    });
    return session;
  }

  public authenticateWithPassword(email: string, password: string): DemoAuthSession {
    const account = findDemoAccountByEmail(email);
    if (!account || !verifyDemoPassword(account, password)) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email address or password');
    }
    return this.issueSession(account.user);
  }

  public authenticateQuickAccess(accountId: DemoAccountId): DemoAuthSession {
    const account = findDemoAccountById(accountId);
    if (!account) {
      throw new ApiError(404, 'DEMO_ACCOUNT_NOT_FOUND', 'Demonstration account not found');
    }
    return this.issueSession(account.user);
  }

  public validateSession(token: string): DemoAuthSession | null {
    const session = this.sessions.get(token);
    if (!session) return null;
    if (Date.now() > session.expiresAt) {
      this.sessions.delete(token);
      return null;
    }
    return session;
  }

  public revokeSession(token: string): DemoUser | null {
    const session = this.sessions.get(token);
    if (!session) return null;
    this.sessions.delete(token);
    this.appendHistory({
      type: 'USER_LOGOUT',
      staffId: session.user.role === 'STAFF' ? session.user.id : undefined,
      staffName: session.user.role === 'STAFF' ? session.user.name : undefined,
      counterId: session.user.assignedCounterId,
      counterLabel: session.user.assignedCounterLabel,
      message: `${session.user.name} (${session.user.role}) signed out`,
      actorName: session.user.name,
      actorRole: session.user.role,
    });
    return session.user;
  }

  public startCustomerSession(staffId: DemoAccountId): {
    staff: DemoStaffMemberState;
    session: ActiveCustomerSession;
  } {
    const staff = this.staffMap.get(staffId);
    if (!staff) {
      throw new ApiError(404, 'STAFF_NOT_FOUND', 'Staff member not found in demonstration store');
    }
    if (staff.activeSession) {
      throw new ApiError(
        409,
        'SESSION_ALREADY_ACTIVE',
        'An active customer session is already in progress for this staff member',
      );
    }

    const counter = this.counterMap.get(staff.counterId);
    if (!counter) {
      throw new ApiError(404, 'COUNTER_NOT_FOUND', 'Assigned counter not found');
    }

    const now = new Date().toISOString();
    this.tokenSequence += 1;
    const tokenNumber = `A-${String(this.tokenSequence).padStart(3, '0')}`;

    const activeSession: ActiveCustomerSession = {
      sessionId: crypto.randomUUID(),
      staffId: staff.id,
      staffName: staff.name,
      counterId: counter.id,
      counterLabel: counter.label,
      tokenNumber,
      startedAt: now,
    };

    staff.availability = 'BUSY';
    staff.activeSession = activeSession;
    staff.lastUpdatedAt = now;

    counter.status = 'BUSY';
    counter.activeSession = activeSession;
    counter.lastUpdatedAt = now;

    this.appendHistory({
      type: 'SESSION_STARTED',
      staffId: staff.id,
      staffName: staff.name,
      counterId: counter.id,
      counterLabel: counter.label,
      tokenNumber,
      message: `${staff.name} started attending customer Token #${tokenNumber} at ${counter.label}`,
      actorName: staff.name,
      actorRole: 'STAFF',
    });

    return { staff: structuredClone(staff), session: structuredClone(activeSession) };
  }

  public completeCustomerSession(staffId: DemoAccountId): {
    staff: DemoStaffMemberState;
    durationSeconds: number;
    tokenNumber: string;
  } {
    const staff = this.staffMap.get(staffId);
    if (!staff) {
      throw new ApiError(404, 'STAFF_NOT_FOUND', 'Staff member not found in demonstration store');
    }
    if (!staff.activeSession) {
      throw new ApiError(
        409,
        'NO_ACTIVE_SESSION',
        'There is no active customer session to complete',
      );
    }

    const counter = this.counterMap.get(staff.counterId);
    if (!counter) {
      throw new ApiError(404, 'COUNTER_NOT_FOUND', 'Assigned counter not found');
    }

    const active = staff.activeSession;
    const startedMs = new Date(active.startedAt).getTime();
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedMs) / 1000));
    const now = new Date().toISOString();

    staff.activeSession = null;
    staff.availability = 'AVAILABLE';
    staff.completedToday += 1;
    staff.totalDurationSeconds += durationSeconds;
    staff.averageDurationSeconds = Math.round(
      staff.totalDurationSeconds / staff.completedToday,
    );
    staff.lastUpdatedAt = now;

    counter.activeSession = null;
    counter.status = 'OPEN';
    counter.servedToday += 1;
    counter.lastUpdatedAt = now;

    const mins = Math.floor(durationSeconds / 60);
    const secs = durationSeconds % 60;
    const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    this.appendHistory({
      type: 'SESSION_COMPLETED',
      staffId: staff.id,
      staffName: staff.name,
      counterId: counter.id,
      counterLabel: counter.label,
      tokenNumber: active.tokenNumber,
      durationSeconds,
      message: `${staff.name} completed customer session Token #${active.tokenNumber} (${formatted})`,
      actorName: staff.name,
      actorRole: 'STAFF',
    });

    return {
      staff: structuredClone(staff),
      durationSeconds,
      tokenNumber: active.tokenNumber,
    };
  }

  public updateStaffAvailability(
    staffId: DemoAccountId,
    availability: 'AVAILABLE' | 'AWAY',
  ): DemoStaffMemberState {
    const staff = this.staffMap.get(staffId);
    if (!staff) {
      throw new ApiError(404, 'STAFF_NOT_FOUND', 'Staff member not found in demonstration store');
    }
    if (staff.activeSession) {
      throw new ApiError(
        409,
        'ACTIVE_SESSION_IN_PROGRESS',
        'Complete the active customer session before changing availability status',
      );
    }

    const counter = this.counterMap.get(staff.counterId);
    if (!counter) {
      throw new ApiError(404, 'COUNTER_NOT_FOUND', 'Assigned counter not found');
    }

    const now = new Date().toISOString();
    staff.availability = availability;
    staff.lastUpdatedAt = now;

    counter.status = availability === 'AVAILABLE' ? 'OPEN' : 'PAUSED';
    counter.lastUpdatedAt = now;

    this.appendHistory({
      type: 'STATUS_CHANGED',
      staffId: staff.id,
      staffName: staff.name,
      counterId: counter.id,
      counterLabel: counter.label,
      message: `${staff.name} changed status to ${availability === 'AVAILABLE' ? 'Available' : 'Away'}`,
      actorName: staff.name,
      actorRole: 'STAFF',
    });

    return structuredClone(staff);
  }

  public resetDemoData(actor: DemoUser): DemoWorkspaceSnapshot {
    this.resetCount += 1;
    this.seedOperationalState(actor);
    return this.getWorkspaceSnapshot();
  }

  public getStaffMember(staffId: DemoAccountId): DemoStaffMemberState | null {
    const staff = this.staffMap.get(staffId);
    return staff ? structuredClone(staff) : null;
  }

  public getStaffPersonalSnapshot(staffId: DemoAccountId): DemoStaffPersonalSnapshot {
    const staff = this.staffMap.get(staffId);
    if (!staff) {
      throw new ApiError(404, 'STAFF_NOT_FOUND', 'Staff member not found in demonstration store');
    }
    const counter = this.counterMap.get(staff.counterId);
    if (!counter) {
      throw new ApiError(404, 'COUNTER_NOT_FOUND', 'Assigned counter not found');
    }

    // Strictly filter history so a staff member only sees their own events or global reset notices
    const scopedHistory = this.history.filter(
      (entry) => entry.staffId === staffId || entry.type === 'SYSTEM_RESET',
    );

    return {
      isDemoData: true,
      serverTime: new Date().toISOString(),
      staff: structuredClone(staff),
      counter: structuredClone(counter),
      history: structuredClone(scopedHistory),
    };
  }

  public getAllStaffIds(): DemoAccountId[] {
    return Array.from(this.staffMap.keys());
  }

  public getWorkspaceSnapshot(): DemoWorkspaceSnapshot {
    const staffList = Array.from(this.staffMap.values());
    const counterList = Array.from(this.counterMap.values());
    const activeSessions = staffList
      .map((member) => member.activeSession)
      .filter((s): s is ActiveCustomerSession => s !== null);

    const totalCompleted = staffList.reduce((sum, s) => sum + s.completedToday, 0);
    const totalDuration = staffList.reduce((sum, s) => sum + s.totalDurationSeconds, 0);

    const summary: DemoSummaryMetrics = {
      totalStaff: staffList.length,
      availableStaff: staffList.filter((s) => s.availability === 'AVAILABLE').length,
      busyStaff: staffList.filter((s) => s.availability === 'BUSY').length,
      awayStaff: staffList.filter((s) => s.availability === 'AWAY').length,
      activeCounters: counterList.filter((c) => c.status === 'OPEN' || c.status === 'BUSY').length,
      busyCounters: counterList.filter((c) => c.status === 'BUSY').length,
      customersAttendedToday: totalCompleted,
      activeSessionsCount: activeSessions.length,
      averageDurationSeconds:
        totalCompleted > 0 ? Math.round(totalDuration / totalCompleted) : 0,
    };

    return {
      isDemoData: true,
      resetCount: this.resetCount,
      lastResetAt: this.lastResetAt,
      serverTime: new Date().toISOString(),
      summary,
      staff: structuredClone(staffList),
      counters: structuredClone(counterList),
      activeSessions: structuredClone(activeSessions),
      history: structuredClone(this.history),
    };
  }

  public getAdminSystemInfo(connectedSockets: number): DemoAdminSystemInfo {
    return {
      isDemoData: true,
      demoMode: true,
      environment: env.NODE_ENV,
      storageMode: 'in-memory-demonstration-store',
      persistenceNotice:
        'Demonstration data is held in an isolated in-memory store and resets whenever the backend restarts or an Administrator triggers Reset Demo Data. Production PostgreSQL business schemas are not yet finalized.',
      passwordHashingAlgorithm: 'scrypt-per-account-salt',
      activeAuthSessions: this.sessions.size,
      connectedSockets,
      resetCount: this.resetCount,
      lastResetAt: this.lastResetAt,
      accounts: listDemoAccountsForAdmin(),
      rbacMatrix: [
        {
          capability: 'Live Staff & Counter Overview',
          admin: true,
          manager: true,
          staff: false,
        },
        {
          capability: 'Active Session Duration Monitoring',
          admin: true,
          manager: true,
          staff: false,
        },
        {
          capability: 'Attend & Complete Own Customer Sessions',
          admin: false,
          manager: false,
          staff: true,
        },
        {
          capability: 'View Other Staff Members Restricted Data',
          admin: true,
          manager: true,
          staff: false,
        },
        {
          capability: 'Administrator Account & Security Configuration',
          admin: true,
          manager: false,
          staff: false,
        },
        {
          capability: 'Reset Demonstration Data',
          admin: true,
          manager: false,
          staff: false,
        },
      ],
    };
  }
}

export const demoStore = new DemoStore();

export function hasRole(user: DemoUser, allowed: readonly UserRole[]): boolean {
  return allowed.includes(user.role);
}
