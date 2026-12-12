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
  files?: {
    saveExcel: (
      defaultFilename: string,
      base64Content: string,
    ) => Promise<{ saved: boolean; filePath?: string; canceled?: boolean }>;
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
  username: string;
  name: string;
  email: string;
  role: UserRole;
  staffCode?: string;
  assignedCounterId?: string;
  assignedCounterLabel?: string;
}

export interface DemoQuickAccessAccount {
  id: DemoAccountId;
  username: string;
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
  visitId: string;
  staffId: DemoAccountId;
  staffName: string;
  counterId: string;
  counterLabel: string;
  tokenNumber: string;
  arrivalTime: string | null;
  startedAt: string;
  visitPurpose: string;
}

export interface WaitingCustomerEntry {
  visitId: string;
  tokenNumber: string;
  arrivalTime: string;
  preferredCounterId?: string;
  preferredCounterLabel?: string;
  visitPurpose: string;
  registeredBy: string;
}

export type InteractionSessionStatus =
  | 'WAITING'
  | 'ATTENDING'
  | 'COMPLETED'
  | 'FOLLOW_UP_REQUIRED'
  | 'CANCELLED'
  | 'CUSTOMER_LEFT';

export type PurchaseStatus = 'PURCHASED' | 'NOT_PURCHASED' | 'NOT_APPLICABLE';

export interface CustomerInteractionRecord {
  visitId: string;
  date: string; // YYYY-MM-DD in Asia/Kolkata
  tokenNumber: string;
  staffId: DemoAccountId | null;
  staffName: string;
  counterId: string | null;
  counterLabel: string;
  arrivalTime: string | null;
  serviceStartTime: string | null;
  serviceEndTime: string | null;
  waitingDurationSeconds: number | null;
  serviceDurationSeconds: number | null;
  totalVisitDurationSeconds: number | null;
  visitPurpose: string;
  serviceOutcome: string | null;
  purchaseStatus: PurchaseStatus;
  purchaseAmount: number | null;
  unsuccessfulSaleReason: string | null;
  followUpRequired: boolean;
  followUpDate: string | null;
  followUpCompleted: boolean;
  remarks: string;
  status: InteractionSessionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StaffDailyActivityRecord {
  id: string;
  date: string; // YYYY-MM-DD IST
  staffId: DemoAccountId;
  staffName: string;
  counterLabel: string;
  loginTime: string;
  logoutTime: string | null;
  loggedInSeconds: number;
  breakSeconds: number;
  handlingSeconds: number;
  availableSeconds: number;
  sessionsCompleted: number;
}

export interface DemoCategoryConfig {
  visitPurposes: string[];
  serviceOutcomes: string[];
  unsuccessfulSaleReasons: string[];
}

export type DateFilterPreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_15_days'
  | 'last_30_days'
  | 'this_week'
  | 'this_month'
  | 'previous_month'
  | 'custom'
  | 'all';

export interface AnalyticsFilterParams {
  datePreset?: DateFilterPreset;
  startDate?: string;
  endDate?: string;
  staffId?: DemoAccountId | 'all';
  counterId?: string;
  visitPurpose?: string;
  serviceOutcome?: string;
  purchaseStatus?: PurchaseStatus | 'all';
  followUpStatus?: 'all' | 'required' | 'pending' | 'completed' | 'overdue' | 'none';
  minWaitSeconds?: number;
  maxWaitSeconds?: number;
  minServiceSeconds?: number;
  maxServiceSeconds?: number;
  minAmount?: number;
  maxAmount?: number;
  status?: InteractionSessionStatus | 'all';
  search?: string;
}

export interface CustomerAnalyticsSummary {
  totalCustomersAttended: number;
  customersCurrentlyWaiting: number;
  customersCurrentlyAttending: number;
  completedSessions: number;
  averageWaitingTimeSeconds: number | null;
  averageServiceTimeSeconds: number | null;
  averageTotalVisitTimeSeconds: number | null;
  longestServiceDurationSeconds: number | null;
  shortestServiceDurationSeconds: number | null;
  averageCustomersPerDay: number | null;
  peakArrivalHour: string | null;
  busiestWorkingDay: string | null;
  customerAbandonmentRate: number | null;
}

export interface StaffPerformanceMetrics {
  staffId: DemoAccountId;
  staffName: string;
  staffCode: string;
  counterId: string;
  counterLabel: string;
  totalCustomersHandled: number;
  averageServiceDurationSeconds: number | null;
  averageWaitingDurationSeconds: number | null;
  customersPerActiveHour: number | null;
  customersPerWorkingHour: number | null;
  totalHandlingSeconds: number;
  totalAvailableSeconds: number;
  totalBreakSeconds: number;
  totalLoggedInSeconds: number;
  staffUtilizationPercent: number | null;
  eligibleSalesOpportunities: number;
  successfulSalesCount: number;
  salesConversionPercent: number | null;
  totalSalesAmount: number;
  averageTransactionValue: number | null;
  pendingFollowUps: number;
  completedFollowUps: number;
  overdueFollowUps: number;
  purposeBreakdown: Array<{ purpose: string; count: number; sales: number }>;
  durationDistribution: Array<{ bucket: string; count: number }>;
  dailyTrend: Array<{
    date: string;
    customers: number;
    sales: number;
    revenue: number;
    avgServiceSeconds: number | null;
  }>;
}

export interface BusinessAnalyticsSummary {
  totalRecordedSalesRevenue: number;
  dailySalesRevenue: number;
  weeklySalesRevenue: number;
  monthlySalesRevenue: number;
  salesConversionRate: number | null;
  eligibleSalesOpportunities: number;
  successfulSalesCount: number;
  lostSalesOpportunities: number;
  mostCommonVisitPurpose: string | null;
  mostCommonUnsuccessfulReason: string | null;
  counterDistribution: Array<{
    counterId: string;
    counterLabel: string;
    customers: number;
    completed: number;
    avgServiceSeconds: number | null;
    avgWaitSeconds: number | null;
    sales: number;
    revenue: number;
    utilizationPercent: number | null;
  }>;
  hourlyDistribution: Array<{
    hour: number;
    label: string;
    arrivals: number;
    completed: number;
    avgWaitSeconds: number | null;
    sales: number;
    revenue: number;
  }>;
  dayWiseDistribution: Array<{
    dayOfWeek: string;
    customers: number;
    completed: number;
    sales: number;
    revenue: number;
  }>;
  staffSalesContribution: Array<{
    staffId: DemoAccountId;
    staffName: string;
    salesCount: number;
    revenue: number;
    sharePercent: number;
  }>;
}

export interface BusinessInsight {
  id: string;
  category: 'traffic' | 'waiting' | 'sales' | 'staff' | 'follow_up' | 'counter';
  severity: 'info' | 'warning' | 'positive';
  title: string;
  description: string;
  supportingMetric: string;
  comparisonPeriod: string;
}

export interface AnalyticsChartsPayload {
  customerTraffic: Array<{ date: string; label: string; customers: number; completed: number }>;
  hourlyDistribution: Array<{ hour: number; label: string; customers: number; sales: number }>;
  staffComparison: Array<{
    staffName: string;
    customers: number;
    sales: number;
    conversionRate: number;
    avgServiceMinutes: number;
  }>;
  salesConversion: Array<{ name: string; value: number }>;
  visitPurpose: Array<{ name: string; value: number }>;
  dailySalesRevenue: Array<{ date: string; label: string; revenue: number; salesCount: number }>;
  averageWaitingTime: Array<{ date: string; label: string; avgWaitMinutes: number }>;
  staffUtilization: Array<{ staffName: string; utilizationPercent: number }>;
  counterPerformance: Array<{
    counterLabel: string;
    customers: number;
    sales: number;
    avgServiceMinutes: number;
  }>;
  unsuccessfulSaleReasons: Array<{ reason: string; count: number }>;
  dayHourHeatmap: Array<{ day: string; hour: number; hourLabel: string; count: number }>;
  followUpFunnel: Array<{ stage: string; count: number }>;
}

export interface AnalyticsDashboardResponse {
  isDemoData: true;
  generatedAt: string;
  dateRange: {
    preset: DateFilterPreset;
    startDate: string;
    endDate: string;
    label: string;
  };
  totalMatchingRecords: number;
  customerAnalytics: CustomerAnalyticsSummary;
  staffPerformance: StaffPerformanceMetrics[];
  businessAnalytics: BusinessAnalyticsSummary;
  charts: AnalyticsChartsPayload;
  insights: BusinessInsight[];
}

export interface PaginatedInteractionsResponse {
  isDemoData: true;
  serverTime: string;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  records: CustomerInteractionRecord[];
}

export type ExcelExportType =
  | 'all'
  | 'filtered'
  | 'today'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'staff'
  | 'custom'
  | 'complete';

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
  waitingQueue: WaitingCustomerEntry[];
  categories: DemoCategoryConfig;
  history: DemoHistoryEntry[];
}

export interface DemoStaffPersonalSnapshot {
  isDemoData: true;
  serverTime: string;
  staff: DemoStaffMemberState;
  counter: DemoCounterState;
  waitingQueue: WaitingCustomerEntry[];
  categories: DemoCategoryConfig;
  recentInteractions: CustomerInteractionRecord[];
  personalStats: {
    totalHandled30Days: number;
    completedToday: number;
    salesToday: number;
    revenueToday: number;
    averageServiceSeconds: number | null;
    averageWaitingSeconds: number | null;
    conversionRatePercent: number | null;
    pendingFollowUps: number;
  };
  history: DemoHistoryEntry[];
}

export interface DemoAdminSystemInfo {
  isDemoData: true;
  demoMode: true;
  environment: string;
  storageMode: 'isolated-demo-file-persistence' | 'in-memory-demonstration-store';
  persistenceNotice: string;
  passwordHashingAlgorithm: 'scrypt-per-account-salt';
  activeAuthSessions: number;
  connectedSockets: number;
  resetCount: number;
  lastResetAt: string;
  totalSeededRecords: number;
  accounts: Array<{
    id: DemoAccountId;
    username: string;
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
  'demo:interaction-updated': (payload: {
    eventType: 'CREATED' | 'UPDATED' | 'RESET';
    record?: CustomerInteractionRecord;
    serverTime: string;
  }) => void;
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
