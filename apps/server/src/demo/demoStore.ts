import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ActiveCustomerSession,
  AnalyticsDashboardResponse,
  AnalyticsFilterParams,
  CustomerInteractionRecord,
  DemoAccountId,
  DemoAdminSystemInfo,
  DemoCategoryConfig,
  DemoCounterState,
  DemoHistoryEntry,
  DemoStaffMemberState,
  DemoStaffPersonalSnapshot,
  DemoSummaryMetrics,
  DemoUser,
  DemoWorkspaceSnapshot,
  PaginatedInteractionsResponse,
  PurchaseStatus,
  StaffDailyActivityRecord,
  UserRole,
  WaitingCustomerEntry,
} from '@oddform/types';
import { env } from '../config/env.js';
import { getDatabasePool } from '../config/database.js';
import { ApiError } from '../middleware/index.js';
import { logger } from '../utils/logger.js';
import {
  findDemoAccountByEmail,
  findDemoAccountById,
  listDemoAccountsForAdmin,
  verifyDemoPassword,
} from './demoAccounts.js';
import {
  computeAnalyticsDashboard,
  filterInteractions,
  isCompletedInteraction,
  isEligibleSalesOpportunity,
} from './demoAnalytics.js';
import {
  DEFAULT_CATEGORY_CONFIG,
  formatISTDate,
  generateDeterministicDemoDataset,
  NON_SALES_PURPOSES,
} from './demoSeedGenerator.js';

export interface DemoAuthSession {
  token: string;
  user: DemoUser;
  createdAt: number;
  expiresAt: number;
}

export interface StartSessionOptions {
  visitId?: string;
  visitPurpose?: string;
}

export interface CompleteSessionPayload {
  visitPurpose?: string;
  serviceOutcome?: string;
  purchaseAmount?: number | null;
  unsuccessfulSaleReason?: string | null;
  followUpRequired?: boolean;
  followUpDate?: string | null;
  remarks?: string;
}

interface PersistedDemoState {
  version: number;
  businessDate: string;
  resetCount: number;
  lastResetAt: string;
  tokenSequence: number;
  todayVisitCounter: number;
  categories: DemoCategoryConfig;
  interactions: CustomerInteractionRecord[];
  staffActivities: StaffDailyActivityRecord[];
  staffAvailability: Record<string, 'AVAILABLE' | 'BUSY' | 'AWAY'>;
  activeSessions: ActiveCustomerSession[];
  history: DemoHistoryEntry[];
  sessions?: DemoAuthSession[];
}

const MAX_HISTORY_ENTRIES = 150;
const DEMO_STATE_VERSION = 2;
const DEMO_STATE_DB_KEY = 'oddform_hosted_demo_v2';
export const BUSINESS_TIMEZONE = 'Asia/Kolkata';

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getBusinessDateIST(date: Date = new Date()): string {
  return istDateFormatter.format(date);
}

function getPersistenceFilePath(): string {
  const baseDir = env.DEMO_DATA_DIR
    ? path.resolve(env.DEMO_DATA_DIR)
    : path.resolve(process.cwd(), '.demo-data');
  return path.join(baseDir, 'oddform-demo-state.json');
}

function shouldPersistToDisk(): boolean {
  if (env.NODE_ENV === 'test') return false;
  if (env.DEMO_DATA_DIR) return true;
  return env.NODE_ENV !== 'production';
}

function shouldPersistToDatabase(): boolean {
  return env.NODE_ENV !== 'test' && getDatabasePool() !== null;
}

/**
 * Isolated demonstration data store with optional local JSON persistence
 * (strictly isolated from production PostgreSQL databases).
 */
class DemoStore {
  private sessions = new Map<string, DemoAuthSession>();
  private staffMap = new Map<DemoAccountId, DemoStaffMemberState>();
  private counterMap = new Map<string, DemoCounterState>();
  private interactions: CustomerInteractionRecord[] = [];
  private staffActivities: StaffDailyActivityRecord[] = [];
  private categories: DemoCategoryConfig = structuredClone(DEFAULT_CATEGORY_CONFIG);
  private history: DemoHistoryEntry[] = [];
  private tokenSequence = 100;
  private todayVisitCounter = 0;
  private resetCount = 0;
  private lastResetAt = new Date().toISOString();
  private businessDate = getBusinessDateIST();
  private clock: () => Date = () => new Date();
  private dbTableReady = false;
  private dbPersistQueue: Promise<void> = Promise.resolve();
  private persistenceBackend: 'postgres' | 'disk' | 'memory' = 'memory';

  constructor() {
    if (this.tryLoadFromDisk()) {
      this.persistenceBackend = 'disk';
    } else {
      this.seedOperationalState();
      if (shouldPersistToDisk()) {
        this.persistenceBackend = 'disk';
      }
    }
  }

  public getPersistenceBackend(): 'postgres' | 'disk' | 'memory' {
    return this.persistenceBackend;
  }

  /**
   * Hydrates isolated demonstration state from PostgreSQL on server startup
   * when DATABASE_URL is configured (e.g. Render / cloud hosted demo).
   * Stored in an isolated `oddform_demo_state` table separate from production schemas.
   */
  public async hydrateFromPersistentStorage(): Promise<void> {
    if (!shouldPersistToDatabase()) return;
    const pool = getDatabasePool();
    if (!pool) return;

    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS oddform_demo_state (
          state_key TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      this.dbTableReady = true;
      this.persistenceBackend = 'postgres';

      const result = await pool.query<{ payload: PersistedDemoState }>(
        'SELECT payload FROM oddform_demo_state WHERE state_key = $1',
        [DEMO_STATE_DB_KEY],
      );

      if (result.rows.length > 0 && result.rows[0]?.payload) {
        if (this.applyPersistedState(result.rows[0].payload)) {
          logger.info('Hydrated isolated demonstration state from PostgreSQL', {
            interactions: this.interactions.length,
            activeSessions: this.sessions.size,
          });
          return;
        }
      }

      // First boot on a fresh database: persist the seeded 30-day dataset
      await this.flushToDatabase(this.buildPersistedPayload());
      logger.info('Initialized isolated demonstration state in PostgreSQL', {
        interactions: this.interactions.length,
      });
    } catch (error) {
      logger.warn('PostgreSQL demo persistence unavailable; falling back to local/memory store', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private buildPersistedPayload(): PersistedDemoState {
    const staffAvailability: Record<string, 'AVAILABLE' | 'BUSY' | 'AWAY'> = {};
    const activeSessions: ActiveCustomerSession[] = [];
    for (const s of this.staffMap.values()) {
      staffAvailability[s.id] = s.availability;
      if (s.activeSession) {
        activeSessions.push(s.activeSession);
      }
    }
    this.pruneExpiredSessions();
    return {
      version: DEMO_STATE_VERSION,
      businessDate: this.businessDate,
      resetCount: this.resetCount,
      lastResetAt: this.lastResetAt,
      tokenSequence: this.tokenSequence,
      todayVisitCounter: this.todayVisitCounter,
      categories: this.categories,
      interactions: this.interactions,
      staffActivities: this.staffActivities,
      staffAvailability,
      activeSessions,
      history: this.history,
      sessions: Array.from(this.sessions.values()),
    };
  }

  private async flushToDatabase(payload: PersistedDemoState): Promise<void> {
    if (!shouldPersistToDatabase() || !this.dbTableReady) return;
    const pool = getDatabasePool();
    if (!pool) return;
    await pool.query(
      `INSERT INTO oddform_demo_state (state_key, payload, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (state_key)
       DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      [DEMO_STATE_DB_KEY, JSON.stringify(payload)],
    );
  }

  private applyPersistedState(parsed: PersistedDemoState): boolean {
    if (parsed.version !== DEMO_STATE_VERSION || !Array.isArray(parsed.interactions)) {
      return false;
    }
    this.businessDate = parsed.businessDate;
    this.resetCount = parsed.resetCount ?? 0;
    this.lastResetAt = parsed.lastResetAt ?? new Date().toISOString();
    this.tokenSequence = parsed.tokenSequence ?? 100;
    this.todayVisitCounter = parsed.todayVisitCounter ?? 0;
    this.categories = parsed.categories ?? structuredClone(DEFAULT_CATEGORY_CONFIG);
    this.interactions = parsed.interactions;
    this.staffActivities = parsed.staffActivities ?? [];
    this.history = parsed.history ?? [];

    this.sessions.clear();
    const nowMs = this.nowDate().getTime();
    for (const sess of parsed.sessions ?? []) {
      if (sess && typeof sess.token === 'string' && sess.expiresAt > nowMs) {
        this.sessions.set(sess.token, sess);
      }
    }

    this.initStaffAndCounters(this.nowDate().toISOString());
    for (const session of parsed.activeSessions ?? []) {
      const staff = this.staffMap.get(session.staffId);
      const counter = this.counterMap.get(session.counterId);
      if (staff && counter) {
        staff.activeSession = session;
        staff.availability = 'BUSY';
        counter.activeSession = session;
        counter.status = 'BUSY';
      }
    }
    for (const [id, avail] of Object.entries(parsed.staffAvailability ?? {})) {
      const staff = this.staffMap.get(id as DemoAccountId);
      const counter = staff ? this.counterMap.get(staff.counterId) : undefined;
      if (staff && counter && !staff.activeSession && avail === 'AWAY') {
        staff.availability = 'AWAY';
        counter.status = 'PAUSED';
      }
    }
    this.recomputeDailyStaffAndCounterMetrics();
    return true;
  }

  /** Allows deterministic testing of midnight IST rollover and session TTLs */
  public setClockForTesting(clockFn: (() => Date) | null): void {
    this.clock = clockFn ?? (() => new Date());
  }

  private nowDate(): Date {
    return this.clock();
  }

  private persistToDisk(): void {
    const needsDisk = shouldPersistToDisk();
    const needsDb = shouldPersistToDatabase() && this.dbTableReady;
    if (!needsDisk && !needsDb) return;

    const payload = this.buildPersistedPayload();

    if (needsDisk) {
      try {
        const filePath = getPersistenceFilePath();
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(payload), 'utf8');
      } catch {
        // Never crash demo mode if disk persistence is unavailable
      }
    }

    if (needsDb) {
      this.dbPersistQueue = this.dbPersistQueue
        .then(() => this.flushToDatabase(payload))
        .catch((error) => {
          logger.warn('Failed to persist demo state to PostgreSQL', {
            error: error instanceof Error ? error.message : String(error),
          });
        });
    }
  }

  private tryLoadFromDisk(): boolean {
    if (!shouldPersistToDisk()) return false;
    try {
      const filePath = getPersistenceFilePath();
      if (!fs.existsSync(filePath)) return false;
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as PersistedDemoState;
      return this.applyPersistedState(parsed);
    } catch {
      return false;
    }
  }

  private initStaffAndCounters(nowIso: string): void {
    this.staffMap.clear();
    this.counterMap.clear();

    const staff01: DemoStaffMemberState = {
      id: 'demo-staff-01',
      name: 'Anu',
      email: 'staff01@oddform.demo',
      staffCode: 'STF-01',
      role: 'STAFF',
      counterId: 'counter-01',
      counterLabel: 'Counter 01',
      availability: 'AVAILABLE',
      activeSession: null,
      completedToday: 0,
      totalDurationSeconds: 0,
      averageDurationSeconds: 0,
      lastUpdatedAt: nowIso,
    };

    const staff02: DemoStaffMemberState = {
      id: 'demo-staff-02',
      name: 'Joel',
      email: 'staff02@oddform.demo',
      staffCode: 'STF-02',
      role: 'STAFF',
      counterId: 'counter-02',
      counterLabel: 'Counter 02',
      availability: 'AVAILABLE',
      activeSession: null,
      completedToday: 0,
      totalDurationSeconds: 0,
      averageDurationSeconds: 0,
      lastUpdatedAt: nowIso,
    };

    this.staffMap.set(staff01.id, staff01);
    this.staffMap.set(staff02.id, staff02);

    this.counterMap.set('counter-01', {
      id: 'counter-01',
      label: 'Counter 01',
      assignedStaffId: 'demo-staff-01',
      assignedStaffName: 'Anu',
      status: 'OPEN',
      activeSession: null,
      servedToday: 0,
      lastUpdatedAt: nowIso,
    });

    this.counterMap.set('counter-02', {
      id: 'counter-02',
      label: 'Counter 02',
      assignedStaffId: 'demo-staff-02',
      assignedStaffName: 'Joel',
      status: 'OPEN',
      activeSession: null,
      servedToday: 0,
      lastUpdatedAt: nowIso,
    });
  }

  /** Dynamically recomputes today's completed counts & average durations from actual interaction records */
  private recomputeDailyStaffAndCounterMetrics(): void {
    const today = this.businessDate;
    for (const staff of this.staffMap.values()) {
      const todayCompleted = this.interactions.filter(
        (r) => r.date === today && r.staffId === staff.id && isCompletedInteraction(r),
      );
      const validDurations = todayCompleted
        .map((r) => r.serviceDurationSeconds)
        .filter((v): v is number => v !== null && v > 0);
      const totalDur = validDurations.reduce((a, b) => a + b, 0);
      staff.completedToday = todayCompleted.length;
      staff.totalDurationSeconds = totalDur;
      staff.averageDurationSeconds =
        validDurations.length > 0 ? Math.round(totalDur / validDurations.length) : 0;
    }

    for (const counter of this.counterMap.values()) {
      const todayServed = this.interactions.filter(
        (r) => r.date === today && r.counterId === counter.id && isCompletedInteraction(r),
      );
      counter.servedToday = todayServed.length;
    }
  }

  private pruneExpiredSessions(): void {
    const nowMs = this.nowDate().getTime();
    for (const [token, session] of this.sessions.entries()) {
      if (nowMs > session.expiresAt) {
        this.sessions.delete(token);
      }
    }
  }

  /**
   * Checks whether the Asia/Kolkata business date has rolled over past midnight.
   * When a new business day starts, daily counters reflect the new date (0 initially)
   * while preserving historical interaction records and any in-progress active session.
   */
  public ensureCurrentBusinessDay(): boolean {
    const currentDate = getBusinessDateIST(this.nowDate());
    if (currentDate === this.businessDate) {
      return false;
    }

    const previousDate = this.businessDate;
    const totalServedYesterday = Array.from(this.staffMap.values()).reduce(
      (sum, member) => sum + member.completedToday,
      0,
    );
    const nowIso = this.nowDate().toISOString();

    this.businessDate = currentDate;
    this.todayVisitCounter = 0;
    this.recomputeDailyStaffAndCounterMetrics();

    for (const member of this.staffMap.values()) {
      member.lastUpdatedAt = nowIso;
    }
    for (const counter of this.counterMap.values()) {
      counter.lastUpdatedAt = nowIso;
    }

    this.appendHistory({
      type: 'SYSTEM_RESET',
      message: `Daily rollover (${BUSINESS_TIMEZONE}): ${previousDate} closed with ${totalServedYesterday} customers served; counters reset for ${currentDate}`,
      actorName: 'System',
      actorRole: 'ADMIN',
    });

    this.persistToDisk();
    return true;
  }

  private seedOperationalState(actor?: DemoUser): void {
    const nowDate = this.nowDate();
    const now = nowDate.toISOString();
    this.businessDate = getBusinessDateIST(nowDate);
    this.categories = structuredClone(DEFAULT_CATEGORY_CONFIG);
    this.initStaffAndCounters(now);

    const generated = generateDeterministicDemoDataset(nowDate);
    this.interactions = generated.interactions;
    this.staffActivities = generated.staffActivities;
    this.tokenSequence = generated.nextTokenSequence;
    this.todayVisitCounter = generated.todayVisitCounter;

    this.recomputeDailyStaffAndCounterMetrics();

    // Build initial recent activity history from the latest completed interactions
    const latestCompleted = this.interactions
      .filter((r) => isCompletedInteraction(r))
      .slice(0, 8);

    this.history = latestCompleted.map((rec) => {
      const dur = rec.serviceDurationSeconds ?? 0;
      const mins = Math.floor(dur / 60);
      const secs = dur % 60;
      const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      return {
        id: crypto.randomUUID(),
        type: 'SESSION_COMPLETED' as const,
        staffId: rec.staffId ?? undefined,
        staffName: rec.staffName,
        counterId: rec.counterId ?? undefined,
        counterLabel: rec.counterLabel,
        tokenNumber: rec.tokenNumber,
        durationSeconds: dur,
        message: `${rec.staffName} completed ${rec.visitPurpose} · Token #${rec.tokenNumber} (${formatted}) — ${rec.serviceOutcome ?? 'Completed'}`,
        actorName: rec.staffName,
        actorRole: 'STAFF' as const,
        timestamp: rec.serviceEndTime ?? rec.updatedAt,
      };
    });

    if (actor) {
      this.appendHistory({
        type: 'SYSTEM_RESET',
        message: `${actor.name} reset the demonstration environment to its deterministic 30-day dataset (${this.interactions.length} records)`,
        actorName: actor.name,
        actorRole: actor.role,
      });
    }

    this.lastResetAt = now;
    this.persistToDisk();
  }

  private appendHistory(
    entry: Omit<DemoHistoryEntry, 'id' | 'timestamp'>,
  ): DemoHistoryEntry {
    const fullEntry: DemoHistoryEntry = {
      ...entry,
      id: crypto.randomUUID(),
      timestamp: this.nowDate().toISOString(),
    };
    this.history.unshift(fullEntry);
    if (this.history.length > MAX_HISTORY_ENTRIES) {
      this.history.length = MAX_HISTORY_ENTRIES;
    }
    return fullEntry;
  }

  private issueSession(user: DemoUser): DemoAuthSession {
    this.pruneExpiredSessions();
    const token = crypto.randomBytes(32).toString('hex');
    const now = this.nowDate().getTime();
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
    this.persistToDisk();
    return session;
  }

  public authenticateWithPassword(identifier: string, password: string): DemoAuthSession {
    const account = findDemoAccountByEmail(identifier);
    if (!account || !verifyDemoPassword(account, password)) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid username/email or password');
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
    if (this.nowDate().getTime() > session.expiresAt) {
      this.sessions.delete(token);
      return null;
    }
    return session;
  }

  public revokeSession(token: string): DemoUser | null {
    const session = this.sessions.get(token);
    if (!session) return null;
    this.sessions.delete(token);

    const activeStaff =
      session.user.role === 'STAFF' ? this.staffMap.get(session.user.id) : undefined;
    const activeTokenNote = activeStaff?.activeSession
      ? ` while Token #${activeStaff.activeSession.tokenNumber} remains active at ${activeStaff.counterLabel}`
      : '';

    this.appendHistory({
      type: 'USER_LOGOUT',
      staffId: session.user.role === 'STAFF' ? session.user.id : undefined,
      staffName: session.user.role === 'STAFF' ? session.user.name : undefined,
      counterId: session.user.assignedCounterId,
      counterLabel: session.user.assignedCounterLabel,
      message: `${session.user.name} (${session.user.role}) signed out${activeTokenNote}`,
      actorName: session.user.name,
      actorRole: session.user.role,
    });
    this.persistToDisk();
    return session.user;
  }

  /** Register a customer arrival into the waiting queue with server-authoritative arrivalTime */
  public registerCustomerArrival(
    actor: DemoUser,
    options: { visitPurpose?: string; preferredCounterId?: string } = {},
  ): CustomerInteractionRecord {
    this.ensureCurrentBusinessDay();
    const nowDate = this.nowDate();
    const nowIso = nowDate.toISOString();
    const dateStr = formatISTDate(nowDate);
    const dateCompact = dateStr.replace(/-/g, '');

    this.todayVisitCounter += 1;
    this.tokenSequence += 1;
    const visitId = `VIS-${dateCompact}-${String(this.todayVisitCounter).padStart(3, '0')}`;
    const tokenNumber = `A-${String(this.tokenSequence).padStart(3, '0')}`;

    const preferredCounter = options.preferredCounterId
      ? this.counterMap.get(options.preferredCounterId)
      : undefined;

    const record: CustomerInteractionRecord = {
      visitId,
      date: dateStr,
      tokenNumber,
      staffId: null,
      staffName: 'Unassigned',
      counterId: preferredCounter?.id ?? null,
      counterLabel: preferredCounter?.label ?? 'Waiting Queue',
      arrivalTime: nowIso,
      serviceStartTime: null,
      serviceEndTime: null,
      waitingDurationSeconds: null,
      serviceDurationSeconds: null,
      totalVisitDurationSeconds: null,
      visitPurpose: options.visitPurpose?.trim() || 'General Enquiry',
      serviceOutcome: null,
      purchaseStatus: 'NOT_APPLICABLE',
      purchaseAmount: null,
      unsuccessfulSaleReason: null,
      followUpRequired: false,
      followUpDate: null,
      followUpCompleted: false,
      remarks: `Registered by ${actor.name}`,
      status: 'WAITING',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.interactions.unshift(record);
    this.persistToDisk();
    return structuredClone(record);
  }

  /** Mark a waiting customer as Customer Left or Cancelled */
  public cancelWaitingArrival(
    visitId: string,
    actor: DemoUser,
    reason: 'CUSTOMER_LEFT' | 'CANCELLED' = 'CUSTOMER_LEFT',
    remarks?: string,
  ): CustomerInteractionRecord {
    const rec = this.interactions.find((r) => r.visitId === visitId);
    if (!rec) {
      throw new ApiError(404, 'INTERACTION_NOT_FOUND', 'Customer visit record not found');
    }
    if (rec.status !== 'WAITING') {
      throw new ApiError(
        409,
        'NOT_WAITING',
        'Only waiting customers can be marked as left or cancelled',
      );
    }
    const nowIso = this.nowDate().toISOString();
    rec.status = reason;
    rec.serviceOutcome = reason === 'CUSTOMER_LEFT' ? 'Customer Left' : 'Other';
    rec.purchaseStatus = NON_SALES_PURPOSES.has(rec.visitPurpose)
      ? 'NOT_APPLICABLE'
      : 'NOT_PURCHASED';
    rec.remarks = remarks?.trim() || (reason === 'CUSTOMER_LEFT' ? 'Customer left waiting queue before service.' : `Cancelled by ${actor.name}.`);
    rec.updatedAt = nowIso;

    this.persistToDisk();
    return structuredClone(rec);
  }

  public startCustomerSession(
    staffId: DemoAccountId,
    options: StartSessionOptions = {},
  ): {
    staff: DemoStaffMemberState;
    session: ActiveCustomerSession;
    interaction: CustomerInteractionRecord;
  } {
    this.ensureCurrentBusinessDay();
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
    if (counter.assignedStaffId !== staff.id) {
      throw new ApiError(
        409,
        'COUNTER_ASSIGNMENT_MISMATCH',
        'Staff member is not currently assigned to this counter',
      );
    }
    if (counter.activeSession && counter.activeSession.staffId !== staff.id) {
      throw new ApiError(
        409,
        'COUNTER_OCCUPIED',
        'Assigned counter is currently occupied by another active session',
      );
    }
    if (staff.availability === 'AWAY' || counter.status === 'PAUSED') {
      throw new ApiError(
        409,
        'STAFF_AWAY',
        'Switch status to Available before attending a customer',
      );
    }

    const nowDate = this.nowDate();
    const nowIso = nowDate.toISOString();

    let interaction: CustomerInteractionRecord;

    if (options.visitId) {
      const waitingRec = this.interactions.find(
        (r) => r.visitId === options.visitId && r.status === 'WAITING',
      );
      if (!waitingRec) {
        throw new ApiError(
          404,
          'WAITING_CUSTOMER_NOT_FOUND',
          'Selected waiting customer is no longer in the queue',
        );
      }
      waitingRec.staffId = staff.id;
      waitingRec.staffName = staff.name;
      waitingRec.counterId = counter.id;
      waitingRec.counterLabel = counter.label;
      waitingRec.serviceStartTime = nowIso;
      if (waitingRec.arrivalTime) {
        const waitSec = Math.max(
          0,
          Math.round((nowDate.getTime() - new Date(waitingRec.arrivalTime).getTime()) / 1000),
        );
        waitingRec.waitingDurationSeconds = waitSec;
      } else {
        waitingRec.waitingDurationSeconds = null;
      }
      if (options.visitPurpose?.trim()) {
        waitingRec.visitPurpose = options.visitPurpose.trim();
      }
      waitingRec.status = 'ATTENDING';
      waitingRec.updatedAt = nowIso;
      interaction = waitingRec;
    } else {
      // Direct walk-in without prior arrival registration -> arrivalTime & waitingDurationSeconds are null (never invented!)
      const dateStr = formatISTDate(nowDate);
      const dateCompact = dateStr.replace(/-/g, '');
      this.todayVisitCounter += 1;
      this.tokenSequence += 1;
      const visitId = `VIS-${dateCompact}-${String(this.todayVisitCounter).padStart(3, '0')}`;
      const tokenNumber = `A-${String(this.tokenSequence).padStart(3, '0')}`;

      interaction = {
        visitId,
        date: dateStr,
        tokenNumber,
        staffId: staff.id,
        staffName: staff.name,
        counterId: counter.id,
        counterLabel: counter.label,
        arrivalTime: null,
        serviceStartTime: nowIso,
        serviceEndTime: null,
        waitingDurationSeconds: null,
        serviceDurationSeconds: null,
        totalVisitDurationSeconds: null,
        visitPurpose: options.visitPurpose?.trim() || 'Product Enquiry',
        serviceOutcome: null,
        purchaseStatus: 'NOT_APPLICABLE',
        purchaseAmount: null,
        unsuccessfulSaleReason: null,
        followUpRequired: false,
        followUpDate: null,
        followUpCompleted: false,
        remarks: '',
        status: 'ATTENDING',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.interactions.unshift(interaction);
    }

    const activeSession: ActiveCustomerSession = {
      sessionId: crypto.randomUUID(),
      visitId: interaction.visitId,
      staffId: staff.id,
      staffName: staff.name,
      counterId: counter.id,
      counterLabel: counter.label,
      tokenNumber: interaction.tokenNumber,
      arrivalTime: interaction.arrivalTime,
      startedAt: nowIso,
      visitPurpose: interaction.visitPurpose,
    };

    staff.availability = 'BUSY';
    staff.activeSession = activeSession;
    staff.lastUpdatedAt = nowIso;

    counter.status = 'BUSY';
    counter.activeSession = activeSession;
    counter.lastUpdatedAt = nowIso;

    this.appendHistory({
      type: 'SESSION_STARTED',
      staffId: staff.id,
      staffName: staff.name,
      counterId: counter.id,
      counterLabel: counter.label,
      tokenNumber: interaction.tokenNumber,
      message: `${staff.name} started attending ${interaction.visitPurpose} · Token #${interaction.tokenNumber} at ${counter.label}`,
      actorName: staff.name,
      actorRole: 'STAFF',
    });

    this.persistToDisk();

    return {
      staff: structuredClone(staff),
      session: structuredClone(activeSession),
      interaction: structuredClone(interaction),
    };
  }

  public updateActiveSessionPurpose(
    staffId: DemoAccountId,
    visitPurpose: string,
  ): CustomerInteractionRecord {
    const staff = this.staffMap.get(staffId);
    if (!staff || !staff.activeSession) {
      throw new ApiError(409, 'NO_ACTIVE_SESSION', 'No active customer session found');
    }
    const rec = this.interactions.find((r) => r.visitId === staff.activeSession!.visitId);
    if (!rec) {
      throw new ApiError(404, 'INTERACTION_NOT_FOUND', 'Active interaction record not found');
    }
    const trimmed = visitPurpose.trim();
    rec.visitPurpose = trimmed;
    rec.updatedAt = this.nowDate().toISOString();
    staff.activeSession.visitPurpose = trimmed;
    const counter = this.counterMap.get(staff.counterId);
    if (counter?.activeSession) {
      counter.activeSession.visitPurpose = trimmed;
    }
    this.persistToDisk();
    return structuredClone(rec);
  }

  public completeCustomerSession(
    staffId: DemoAccountId,
    payload: CompleteSessionPayload = {},
  ): {
    staff: DemoStaffMemberState;
    durationSeconds: number;
    tokenNumber: string;
    interaction: CustomerInteractionRecord;
  } {
    this.ensureCurrentBusinessDay();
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
    const nowDate = this.nowDate();
    const nowIso = nowDate.toISOString();
    const startedMs = new Date(active.startedAt).getTime();
    const durationSeconds = Math.max(1, Math.round((nowDate.getTime() - startedMs) / 1000));

    const rec = this.interactions.find((r) => r.visitId === active.visitId);
    if (!rec) {
      throw new ApiError(404, 'INTERACTION_NOT_FOUND', 'Active interaction record not found');
    }

    const purpose = payload.visitPurpose?.trim() || rec.visitPurpose;
    const outcome = payload.serviceOutcome?.trim() || 'Service Completed';
    const isPurchased = outcome === 'Purchased';
    const isNonSales = NON_SALES_PURPOSES.has(purpose) && !isPurchased;

    const purchaseStatus: PurchaseStatus = isPurchased
      ? 'PURCHASED'
      : isNonSales
        ? 'NOT_APPLICABLE'
        : 'NOT_PURCHASED';

    const purchaseAmount =
      isPurchased && payload.purchaseAmount !== undefined && payload.purchaseAmount !== null
        ? Math.round(payload.purchaseAmount)
        : null;

    const followUpRequired =
      payload.followUpRequired === true || outcome === 'Follow-up Required';

    let unsuccessfulSaleReason: string | null = null;
    if (!isPurchased && !isNonSales) {
      if (payload.unsuccessfulSaleReason?.trim()) {
        unsuccessfulSaleReason = payload.unsuccessfulSaleReason.trim();
      } else if (
        outcome === 'Product Unavailable' ||
        outcome === 'Price Concern' ||
        outcome === 'Customer Not Interested'
      ) {
        unsuccessfulSaleReason = outcome;
      }
    }

    rec.visitPurpose = purpose;
    rec.serviceEndTime = nowIso;
    rec.serviceDurationSeconds = durationSeconds;
    rec.totalVisitDurationSeconds =
      rec.arrivalTime !== null
        ? Math.max(
            durationSeconds,
            Math.round((nowDate.getTime() - new Date(rec.arrivalTime).getTime()) / 1000),
          )
        : null;
    rec.serviceOutcome = outcome;
    rec.purchaseStatus = purchaseStatus;
    rec.purchaseAmount = purchaseAmount;
    rec.unsuccessfulSaleReason = unsuccessfulSaleReason;
    rec.followUpRequired = followUpRequired;
    rec.followUpDate = followUpRequired ? (payload.followUpDate ?? null) : null;
    rec.followUpCompleted = false;
    rec.remarks = payload.remarks?.trim() ?? '';
    rec.status =
      outcome === 'Customer Left'
        ? 'CUSTOMER_LEFT'
        : followUpRequired
          ? 'FOLLOW_UP_REQUIRED'
          : 'COMPLETED';
    rec.updatedAt = nowIso;

    // Update staff & counter states
    staff.activeSession = null;
    staff.availability = 'AVAILABLE';
    staff.lastUpdatedAt = nowIso;

    counter.activeSession = null;
    counter.status = 'OPEN';
    counter.lastUpdatedAt = nowIso;

    // Update today's staff activity record
    const todayAct = this.staffActivities.find(
      (a) => a.date === rec.date && a.staffId === staff.id,
    );
    if (todayAct) {
      todayAct.handlingSeconds += durationSeconds;
      todayAct.sessionsCompleted += 1;
      const workingExclBreak = Math.max(
        todayAct.handlingSeconds,
        todayAct.loggedInSeconds - todayAct.breakSeconds,
      );
      todayAct.availableSeconds = Math.max(0, workingExclBreak - todayAct.handlingSeconds);
    }

    this.recomputeDailyStaffAndCounterMetrics();

    const mins = Math.floor(durationSeconds / 60);
    const secs = durationSeconds % 60;
    const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const amountSuffix =
      purchaseAmount !== null ? ` · ₹${purchaseAmount.toLocaleString('en-IN')}` : '';

    this.appendHistory({
      type: 'SESSION_COMPLETED',
      staffId: staff.id,
      staffName: staff.name,
      counterId: counter.id,
      counterLabel: counter.label,
      tokenNumber: active.tokenNumber,
      durationSeconds,
      message: `${staff.name} completed Token #${active.tokenNumber} (${formatted}) · ${outcome}${amountSuffix}`,
      actorName: staff.name,
      actorRole: 'STAFF',
    });

    this.persistToDisk();

    return {
      staff: structuredClone(staff),
      durationSeconds,
      tokenNumber: active.tokenNumber,
      interaction: structuredClone(rec),
    };
  }

  public updateFollowUp(
    visitId: string,
    followUpCompleted: boolean,
    remarks: string | undefined,
    actor: DemoUser,
  ): CustomerInteractionRecord {
    const rec = this.interactions.find((r) => r.visitId === visitId);
    if (!rec) {
      throw new ApiError(404, 'INTERACTION_NOT_FOUND', 'Customer visit record not found');
    }
    if (actor.role === 'STAFF' && rec.staffId !== actor.id) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only update follow-ups assigned to you');
    }
    rec.followUpCompleted = followUpCompleted;
    if (followUpCompleted && rec.status === 'FOLLOW_UP_REQUIRED') {
      rec.status = 'COMPLETED';
    } else if (!followUpCompleted && rec.followUpRequired && rec.status === 'COMPLETED') {
      rec.status = 'FOLLOW_UP_REQUIRED';
    }
    if (remarks !== undefined && remarks.trim().length > 0) {
      rec.remarks = remarks.trim();
    }
    rec.updatedAt = this.nowDate().toISOString();
    this.persistToDisk();
    return structuredClone(rec);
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

    const targetCounterStatus = availability === 'AVAILABLE' ? 'OPEN' : 'PAUSED';
    if (staff.availability === availability && counter.status === targetCounterStatus) {
      return structuredClone(staff);
    }

    const now = this.nowDate().toISOString();
    staff.availability = availability;
    staff.lastUpdatedAt = now;

    counter.status = targetCounterStatus;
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

    this.persistToDisk();
    return structuredClone(staff);
  }

  public getCategories(): DemoCategoryConfig {
    return structuredClone(this.categories);
  }

  public updateCategories(next: DemoCategoryConfig, actor: DemoUser): DemoCategoryConfig {
    this.categories = {
      visitPurposes: Array.from(new Set(next.visitPurposes.map((s) => s.trim()).filter(Boolean))),
      serviceOutcomes: Array.from(
        new Set(next.serviceOutcomes.map((s) => s.trim()).filter(Boolean)),
      ),
      unsuccessfulSaleReasons: Array.from(
        new Set(next.unsuccessfulSaleReasons.map((s) => s.trim()).filter(Boolean)),
      ),
    };
    this.appendHistory({
      type: 'SYSTEM_RESET',
      message: `${actor.name} updated visit purpose and outcome categories`,
      actorName: actor.name,
      actorRole: actor.role,
    });
    this.persistToDisk();
    return structuredClone(this.categories);
  }

  public resetDemoData(actor: DemoUser): DemoWorkspaceSnapshot {
    this.resetCount += 1;
    this.seedOperationalState(actor);
    return this.getWorkspaceSnapshot();
  }

  public getWaitingQueue(): WaitingCustomerEntry[] {
    return this.interactions
      .filter((r) => r.status === 'WAITING')
      .sort(
        (a, b) =>
          new Date(a.arrivalTime ?? a.createdAt).getTime() -
          new Date(b.arrivalTime ?? b.createdAt).getTime(),
      )
      .map((r) => ({
        visitId: r.visitId,
        tokenNumber: r.tokenNumber,
        arrivalTime: r.arrivalTime ?? r.createdAt,
        preferredCounterId: r.counterId ?? undefined,
        preferredCounterLabel: r.counterId ? r.counterLabel : undefined,
        visitPurpose: r.visitPurpose,
        registeredBy: r.remarks || 'Reception',
      }));
  }

  public queryInteractions(
    filters: AnalyticsFilterParams,
    options: {
      page?: number;
      pageSize?: number;
      sortBy?: string;
      sortDir?: 'asc' | 'desc';
      enforceStaffId?: DemoAccountId;
    } = {},
  ): PaginatedInteractionsResponse {
    this.ensureCurrentBusinessDay();
    const { filtered } = filterInteractions(
      this.interactions,
      filters,
      this.nowDate(),
      options.enforceStaffId,
    );

    const sortBy = options.sortBy ?? 'createdAt';
    const dir = options.sortDir === 'asc' ? 1 : -1;

    const sorted = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'visitId':
          return a.visitId.localeCompare(b.visitId) * dir;
        case 'date':
          return a.date.localeCompare(b.date) * dir;
        case 'staffName':
          return a.staffName.localeCompare(b.staffName) * dir;
        case 'counterLabel':
          return a.counterLabel.localeCompare(b.counterLabel) * dir;
        case 'waitingDurationSeconds':
          return ((a.waitingDurationSeconds ?? -1) - (b.waitingDurationSeconds ?? -1)) * dir;
        case 'serviceDurationSeconds':
          return ((a.serviceDurationSeconds ?? -1) - (b.serviceDurationSeconds ?? -1)) * dir;
        case 'totalVisitDurationSeconds':
          return ((a.totalVisitDurationSeconds ?? -1) - (b.totalVisitDurationSeconds ?? -1)) * dir;
        case 'visitPurpose':
          return a.visitPurpose.localeCompare(b.visitPurpose) * dir;
        case 'serviceOutcome':
          return (a.serviceOutcome ?? '').localeCompare(b.serviceOutcome ?? '') * dir;
        case 'purchaseAmount':
          return ((a.purchaseAmount ?? -1) - (b.purchaseAmount ?? -1)) * dir;
        case 'status':
          return a.status.localeCompare(b.status) * dir;
        case 'arrivalTime':
          return (
            (new Date(a.arrivalTime ?? a.createdAt).getTime() -
              new Date(b.arrivalTime ?? b.createdAt).getTime()) *
            dir
          );
        case 'serviceStartTime':
          return (
            (new Date(a.serviceStartTime ?? a.createdAt).getTime() -
              new Date(b.serviceStartTime ?? b.createdAt).getTime()) *
            dir
          );
        default:
          return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
      }
    });

    const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));
    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, options.page ?? 1));
    const startIdx = (page - 1) * pageSize;
    const records = sorted.slice(startIdx, startIdx + pageSize);

    return {
      isDemoData: true,
      serverTime: this.nowDate().toISOString(),
      total,
      page,
      pageSize,
      totalPages,
      records: structuredClone(records),
    };
  }

  public getFilteredInteractionsForExport(
    filters: AnalyticsFilterParams,
    enforceStaffId?: DemoAccountId,
  ): {
    records: CustomerInteractionRecord[];
    activities: StaffDailyActivityRecord[];
    analytics: AnalyticsDashboardResponse;
  } {
    this.ensureCurrentBusinessDay();
    const nowDate = this.nowDate();
    const { filtered, dateRange } = filterInteractions(
      this.interactions,
      filters,
      nowDate,
      enforceStaffId,
    );
    const activities = this.staffActivities.filter((a) => {
      if (enforceStaffId && a.staffId !== enforceStaffId) return false;
      if (filters.staffId && filters.staffId !== 'all' && a.staffId !== filters.staffId) return false;
      if (dateRange.preset !== 'all') {
        if (a.date < dateRange.startDate || a.date > dateRange.endDate) return false;
      }
      return true;
    });
    const analytics = computeAnalyticsDashboard(
      this.interactions,
      this.staffActivities,
      filters,
      nowDate,
      enforceStaffId,
    );
    return {
      records: structuredClone(filtered),
      activities: structuredClone(activities),
      analytics,
    };
  }

  public getAnalyticsDashboard(
    filters: AnalyticsFilterParams,
    enforceStaffId?: DemoAccountId,
  ): AnalyticsDashboardResponse {
    this.ensureCurrentBusinessDay();
    return computeAnalyticsDashboard(
      this.interactions,
      this.staffActivities,
      filters,
      this.nowDate(),
      enforceStaffId,
    );
  }

  public getStaffMember(staffId: DemoAccountId): DemoStaffMemberState | null {
    const staff = this.staffMap.get(staffId);
    return staff ? structuredClone(staff) : null;
  }

  public getStaffPersonalSnapshot(staffId: DemoAccountId): DemoStaffPersonalSnapshot {
    this.ensureCurrentBusinessDay();
    const staff = this.staffMap.get(staffId);
    if (!staff) {
      throw new ApiError(404, 'STAFF_NOT_FOUND', 'Staff member not found in demonstration store');
    }
    const counter = this.counterMap.get(staff.counterId);
    if (!counter) {
      throw new ApiError(404, 'COUNTER_NOT_FOUND', 'Assigned counter not found');
    }

    // Strictly filter history & interactions so a staff member only sees their own records
    const scopedHistory = this.history.filter(
      (entry) => entry.staffId === staffId || entry.type === 'SYSTEM_RESET',
    );
    const personalInteractions = this.interactions.filter((r) => r.staffId === staffId);
    const personalCompleted = personalInteractions.filter(isCompletedInteraction);
    const todayCompleted = personalCompleted.filter((r) => r.date === this.businessDate);
    const todaySales = todayCompleted.filter((r) => r.purchaseStatus === 'PURCHASED');
    const revenueToday = todaySales.reduce((s, r) => s + (r.purchaseAmount ?? 0), 0);

    const validServiceSecs = personalCompleted
      .map((r) => r.serviceDurationSeconds)
      .filter((v): v is number => v !== null && v > 0);
    const validWaitSecs = personalInteractions
      .map((r) => r.waitingDurationSeconds)
      .filter((v): v is number => v !== null && v >= 0);
    const eligible = personalCompleted.filter(isEligibleSalesOpportunity);
    const salesAll = personalCompleted.filter((r) => r.purchaseStatus === 'PURCHASED');
    const pendingFollowUps = personalInteractions.filter(
      (r) => r.followUpRequired && !r.followUpCompleted,
    ).length;

    return {
      isDemoData: true,
      serverTime: this.nowDate().toISOString(),
      staff: structuredClone(staff),
      counter: structuredClone(counter),
      waitingQueue: this.getWaitingQueue(),
      categories: this.getCategories(),
      recentInteractions: structuredClone(personalInteractions.slice(0, 30)),
      personalStats: {
        totalHandled30Days: personalCompleted.length,
        completedToday: todayCompleted.length,
        salesToday: todaySales.length,
        revenueToday,
        averageServiceSeconds:
          validServiceSecs.length > 0
            ? Math.round(validServiceSecs.reduce((a, b) => a + b, 0) / validServiceSecs.length)
            : null,
        averageWaitingSeconds:
          validWaitSecs.length > 0
            ? Math.round(validWaitSecs.reduce((a, b) => a + b, 0) / validWaitSecs.length)
            : null,
        conversionRatePercent:
          eligible.length > 0
            ? Math.round((salesAll.length / eligible.length) * 1000) / 10
            : null,
        pendingFollowUps,
      },
      history: structuredClone(scopedHistory),
    };
  }

  public getAllStaffIds(): DemoAccountId[] {
    return Array.from(this.staffMap.keys());
  }

  public getWorkspaceSnapshot(): DemoWorkspaceSnapshot {
    this.ensureCurrentBusinessDay();
    const staffList = Array.from(this.staffMap.values());
    const counterList = Array.from(this.counterMap.values());
    const activeSessions = staffList
      .map((member) => member.activeSession)
      .filter((s): s is ActiveCustomerSession => s !== null)
      .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());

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
      serverTime: this.nowDate().toISOString(),
      summary,
      staff: structuredClone(staffList),
      counters: structuredClone(counterList),
      activeSessions: structuredClone(activeSessions),
      waitingQueue: this.getWaitingQueue(),
      categories: this.getCategories(),
      history: structuredClone(this.history),
    };
  }

  public getAdminSystemInfo(connectedSockets: number): DemoAdminSystemInfo {
    this.pruneExpiredSessions();
    const persisted = shouldPersistToDisk();
    return {
      isDemoData: true,
      demoMode: true,
      environment: env.NODE_ENV,
      storageMode: persisted
        ? 'isolated-demo-file-persistence'
        : 'in-memory-demonstration-store',
      persistenceNotice: persisted
        ? 'Demonstration data is persisted in an isolated local demo snapshot (.demo-data/oddform-demo-state.json) across backend restarts without touching production PostgreSQL. Use Reset Demo Data to regenerate the deterministic 30-day dataset.'
        : 'Demonstration data is held in an isolated in-memory store for test execution.',
      passwordHashingAlgorithm: 'scrypt-per-account-salt',
      activeAuthSessions: this.sessions.size,
      connectedSockets,
      resetCount: this.resetCount,
      lastResetAt: this.lastResetAt,
      totalSeededRecords: this.interactions.length,
      accounts: listDemoAccountsForAdmin(),
      rbacMatrix: [
        { capability: 'Live Staff & Counter Overview', admin: true, manager: true, staff: false },
        { capability: 'Customer Activity & Real-time Reports Table', admin: true, manager: true, staff: false },
        { capability: 'Business Intelligence Charts & Insights', admin: true, manager: true, staff: false },
        { capability: 'Multi-Sheet Business Excel Export (.xlsx)', admin: true, manager: true, staff: false },
        { capability: 'Personal Staff History & Performance Export', admin: true, manager: true, staff: true },
        { capability: 'Attend & Complete Own Customer Sessions', admin: false, manager: false, staff: true },
        { capability: 'Configure Visit Purposes & Outcomes', admin: true, manager: false, staff: false },
        { capability: 'Reset Demonstration Data', admin: true, manager: false, staff: false },
      ],
    };
  }
}

export const demoStore = new DemoStore();

export function hasRole(user: DemoUser, allowed: readonly UserRole[]): boolean {
  return allowed.includes(user.role);
}
