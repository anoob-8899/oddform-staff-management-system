/**
 * Shared types for the Oddform Staff Management System.
 * Phase One — Foundation types only (no finalized business schemas).
 */

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export type DesktopWindowAction = 'minimize' | 'restore-compact' | 'close';

export interface DesktopWindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  displayWorkArea: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  scaleFactor: number;
}

export interface DesktopWindowState {
  isMaximized: boolean;
  isMinimized: boolean;
  isCompactDocked: boolean;
  bounds: DesktopWindowBounds;
}

export interface DesktopBridge {
  window: {
    control: (action: DesktopWindowAction) => Promise<void>;
    getState: () => Promise<DesktopWindowState>;
    onStateChange: (listener: (state: DesktopWindowState) => void) => () => void;
  };
  theme: {
    getPreference: () => Promise<ThemePreference>;
    setPreference: (preference: ThemePreference) => Promise<ThemePreference>;
    getSystemTheme: () => Promise<ResolvedTheme>;
    onSystemThemeChange: (listener: (theme: ResolvedTheme) => void) => () => void;
  };
  app: {
    getVersion: () => Promise<string>;
    getPlatform: () => Promise<string>;
  };
}

export type DatabaseConnectionStatus = 'connected' | 'unconfigured' | 'unreachable';

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: {
    status: DatabaseConnectionStatus;
    configured: boolean;
    latencyMs: number | null;
  };
  realtime: {
    enabled: boolean;
    connectedClients: number;
  };
}

/**
 * Reserved RBAC role placeholders & Phase 1.2 Demonstration roles.
 */
export type SystemRole = 'admin' | 'staff' | 'supervisor';
export type UserRole = 'ADMIN' | 'MANAGER' | 'STAFF';

/**
 * Phase 1.2 Interactive Demonstration Account & Session Contracts.
 * Clearly isolated from future production database schemas.
 */
export type DemoAccountId = 'demo-admin' | 'demo-manager' | 'demo-staff-01' | 'demo-staff-02';

export type StaffAvailability = 'AVAILABLE' | 'BUSY' | 'AWAY';

export type CounterOperationalStatus = 'OPEN' | 'BUSY' | 'PAUSED';

export interface DemoUser {
  id: DemoAccountId;
  name: string;
  email: string;
  role: UserRole;
  staffCode?: string;
  assignedCounterId?: string;
  assignedCounterLabel?: string;
}

export interface DemoQuickAccessAccount {
  id: DemoAccountId;
  label: string;
  name: string;
  email: string;
  role: UserRole;
  counterLabel?: string;
}

export interface DemoAuthConfig {
  demoMode: boolean;
  environment: string;
  persistenceNote: string;
  quickAccessAccounts: DemoQuickAccessAccount[];
}

export interface DemoLoginResponse {
  token: string;
  expiresAt: string;
  user: DemoUser;
  demoMode: true;
}

export interface DemoSessionResponse {
  user: DemoUser;
  expiresAt: string;
  demoMode: true;
}

export interface ActiveCustomerSession {
  sessionId: string;
  staffId: DemoAccountId;
  staffName: string;
  counterId: string;
  counterLabel: string;
  tokenNumber: string;
  startedAt: string;
}

export interface DemoStaffMemberState {
  id: DemoAccountId;
  name: string;
  email: string;
  staffCode: string;
  role: 'STAFF';
  counterId: string;
  counterLabel: string;
  availability: StaffAvailability;
  activeSession: ActiveCustomerSession | null;
  completedToday: number;
  totalDurationSeconds: number;
  averageDurationSeconds: number;
  lastUpdatedAt: string;
}

export interface DemoCounterState {
  id: string;
  label: string;
  assignedStaffId: DemoAccountId;
  assignedStaffName: string;
  status: CounterOperationalStatus;
  activeSession: ActiveCustomerSession | null;
  servedToday: number;
  lastUpdatedAt: string;
}

export type DemoHistoryEventType =
  | 'SESSION_STARTED'
  | 'SESSION_COMPLETED'
  | 'STATUS_CHANGED'
  | 'SYSTEM_RESET'
  | 'USER_LOGIN'
  | 'USER_LOGOUT';

export interface DemoHistoryEntry {
  id: string;
  type: DemoHistoryEventType;
  staffId?: DemoAccountId;
  staffName?: string;
  counterId?: string;
  counterLabel?: string;
  tokenNumber?: string;
  durationSeconds?: number;
  message: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: string;
}

export interface DemoSummaryMetrics {
  totalStaff: number;
  availableStaff: number;
  busyStaff: number;
  awayStaff: number;
  activeCounters: number;
  busyCounters: number;
  customersAttendedToday: number;
  activeSessionsCount: number;
  averageDurationSeconds: number;
}

export interface DemoWorkspaceSnapshot {
  isDemoData: true;
  resetCount: number;
  lastResetAt: string;
  serverTime: string;
  summary: DemoSummaryMetrics;
  staff: DemoStaffMemberState[];
  counters: DemoCounterState[];
  activeSessions: ActiveCustomerSession[];
  history: DemoHistoryEntry[];
}

export interface DemoStaffPersonalSnapshot {
  isDemoData: true;
  serverTime: string;
  staff: DemoStaffMemberState;
  counter: DemoCounterState;
  history: DemoHistoryEntry[];
}

export interface DemoAdminSystemInfo {
  isDemoData: true;
  demoMode: true;
  environment: string;
  storageMode: 'in-memory-demonstration-store';
  persistenceNotice: string;
  passwordHashingAlgorithm: 'scrypt-per-account-salt';
  activeAuthSessions: number;
  connectedSockets: number;
  resetCount: number;
  lastResetAt: string;
  accounts: Array<{
    id: DemoAccountId;
    name: string;
    email: string;
    role: UserRole;
    assignedCounterLabel: string | null;
  }>;
  rbacMatrix: Array<{
    capability: string;
    admin: boolean;
    manager: boolean;
    staff: boolean;
  }>;
}

/**
 * Socket.IO event contracts for centralized real-time synchronization.
 */
export interface RealtimeServerToClientEvents {
  'system:connected': (payload: {
    socketId: string;
    serverTime: string;
    userId: DemoAccountId;
    role: UserRole;
  }) => void;
  'system:heartbeat': (payload: { serverTime: string; connectedClients: number }) => void;
  'staff:status-channel-ready': (payload: { channel: string; note: string }) => void;
  'counter:status-channel-ready': (payload: { channel: string; note: string }) => void;
  'demo:state-updated': (snapshot: DemoWorkspaceSnapshot) => void;
  'demo:staff-updated': (snapshot: DemoStaffPersonalSnapshot) => void;
  'demo:session-invalidated': (payload: { reason: string }) => void;
}

export interface RealtimeClientToServerEvents {
  'system:ping': (ack: (payload: { pong: true; serverTime: string }) => void) => void;
  'channel:subscribe': (channel: 'staff' | 'counters' | 'sessions') => void;
}

/**
 * Clearly marked demonstration-only types for Phase One UI previews.
 */
export type DemoAvailabilityState = 'available' | 'serving' | 'away';

export interface DemoStaffPreview {
  isDemoData: true;
  staffName: string;
  staffCode: string;
  counterLabel: string;
  availability: DemoAvailabilityState;
  activeSessionLabel: string | null;
  sessionSeconds: number;
  dailyCount: number;
  averageDurationLabel: string;
}

export interface DemoNotificationItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  unread: boolean;
}

export interface DemoActivityItem {
  id: string;
  label: string;
  counter: string;
  duration: string;
  timestamp: string;
  status: 'completed' | 'in-progress' | 'paused';
}
