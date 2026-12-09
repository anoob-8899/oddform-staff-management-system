/**
 * Shared types for the Oddform Staff Management System.
 * Phase One — Foundation types only (no finalized business schemas).
 */

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export type DesktopWindowAction = 'minimize' | 'toggle-maximize' | 'restore-compact' | 'close';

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
 * Reserved RBAC role placeholders (not finalized business permissions).
 */
export type SystemRole = 'admin' | 'staff' | 'supervisor';

/**
 * Socket.IO event contracts prepared for centralized real-time synchronization.
 */
export interface RealtimeServerToClientEvents {
  'system:connected': (payload: { socketId: string; serverTime: string }) => void;
  'system:heartbeat': (payload: { serverTime: string; connectedClients: number }) => void;
  'staff:status-channel-ready': (payload: { channel: string; note: string }) => void;
  'counter:status-channel-ready': (payload: { channel: string; note: string }) => void;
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
