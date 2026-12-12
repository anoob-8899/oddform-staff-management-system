import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Home,
  LogOut,
  PlayCircle,
  RefreshCw,
  Settings,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  ApiRequestError,
  BottomNav,
  Button,
  DemoBadge,
  GlassCard,
  LoginScreen,
  ModalDialog,
  StartupLoaderCard,
  StatusBadge,
  ThemeSelector,
  useBackendStartup,
  type BottomNavItem,
} from '@oddform/ui';
import type {
  DemoAccountId,
  DemoAuthConfig,
  DemoStaffPersonalSnapshot,
  DemoUser,
  DesktopWindowAction,
  DesktopWindowState,
  HealthResponse,
  RealtimeClientToServerEvents,
  RealtimeServerToClientEvents,
  StaffAvailability,
} from '@oddform/types';
import {
  ADMIN_PORTAL_URL,
  desktopApi,
  getDesktopStoredToken,
  setDesktopStoredToken,
  SOCKET_URL,
} from './api';
import { TitleBar } from './components/TitleBar';

type NavTab = 'home' | 'activity' | 'settings';
type TypedSocket = Socket<RealtimeServerToClientEvents, RealtimeClientToServerEvents>;

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatElapsedSince(isoTimestamp: string, nowMs: number): string {
  const startedMs = new Date(isoTimestamp).getTime();
  if (Number.isNaN(startedMs)) return '00:00';
  return formatTimer(Math.floor((nowMs - startedMs) / 1000));
}

function formatTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return date.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function availabilityLabel(state: StaffAvailability): string {
  if (state === 'AVAILABLE') return 'Available';
  if (state === 'BUSY') return 'Busy';
  return 'Away';
}

function availabilityTone(state: StaffAvailability): 'positive' | 'warning' | 'neutral' {
  if (state === 'AVAILABLE') return 'positive';
  if (state === 'BUSY') return 'warning';
  return 'neutral';
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [windowState, setWindowState] = useState<DesktopWindowState | null>(null);

  // Auth & Demo config (with 90s startup wake-up retry for Render free tier)
  const startup = useBackendStartup<DemoAuthConfig>(
    (signal) => desktopApi.getDemoConfig(signal),
  );
  const config = startup.data;
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );

  const [token, setToken] = useState<string | null>(() => getDesktopStoredToken());
  const [user, setUser] = useState<DemoUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() => Boolean(getDesktopStoredToken()));

  // Live Staff Personal Snapshot (synchronized via centralized Socket.IO backend)
  const [snapshot, setSnapshot] = useState<DemoStaffPersonalSnapshot | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastCompletedNote, setLastCompletedNote] = useState<string | null>(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  // Compact Completion Form Modal state (Phase 5)
  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [outcome, setOutcome] = useState('Purchased');
  const [purchaseAmount, setPurchaseAmount] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [followUpRequired, setFollowUpRequired] = useState(false);
  const [followUpDate, setFollowUpDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  // 1-second clock for active session timer (derived from server startedAt; unaffected by theme switches)
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Live backend health check
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  const socketRef = useRef<TypedSocket | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Subscribe to Electron window state
  useEffect(() => {
    const bridge = window.oddformDesktop;
    if (!bridge) return;
    void bridge.window.getState().then(setWindowState);
    return bridge.window.onStateChange(setWindowState);
  }, []);

  const fetchHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const data = await desktopApi.getHealth();
      setHealth(data);
    } catch {
      setHealth(null);
      setHealthError('Central API offline');
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (startup.isConnected) {
      void fetchHealth();
    }
  }, [startup.isConnected, fetchHealth]);

  // Restore session from per-window sessionStorage once startup connectivity is confirmed
  useEffect(() => {
    let active = true;
    const stored = getDesktopStoredToken();
    if (!stored) {
      setAuthChecking(false);
      return;
    }

    if (startup.isConnecting) {
      return;
    }

    if (startup.status === 'error') {
      setAuthChecking(false);
      return;
    }

    const restore = async () => {
      try {
        const session = await desktopApi.getMe(stored);
        if (!active) return;
        setToken(stored);
        setUser(session.user);
        setSessionNotice(null);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
          setDesktopStoredToken(null);
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    };
    void restore();

    return () => {
      active = false;
    };
  }, [startup.isConnecting, startup.status]);

  // Connect authenticated Socket.IO client when logged in as STAFF
  useEffect(() => {
    if (!token || !user || user.role !== 'STAFF') {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
      setSnapshot(null);
      return;
    }

    void desktopApi
      .getStaffSnapshot(token)
      .then(setSnapshot)
      .catch(() => {
        // Socket push will populate once connected
      });

    const socket: TypedSocket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1_500,
      reconnectionDelayMax: 10_000,
      randomizationFactor: 0.3,
      timeout: 20_000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      void desktopApi
        .getStaffSnapshot(token)
        .then(setSnapshot)
        .catch(() => {});
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('connect_error', (err) => {
      setSocketConnected(false);
      if (err.message === 'SESSION_INVALID' || err.message === 'UNAUTHORIZED') {
        setDesktopStoredToken(null);
        setToken(null);
        setUser(null);
        setSnapshot(null);
        setSessionNotice('Your session expired or the server restarted. Please sign in again.');
      }
    });

    const handleOnline = () => {
      if (socket.disconnected) {
        socket.connect();
      }
    };
    const handleOffline = () => {
      setSocketConnected(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    socket.on('demo:staff-updated', (nextSnapshot) => {
      setSnapshot(nextSnapshot);
      const latestEvent = nextSnapshot.history[0];
      if (latestEvent?.type === 'SYSTEM_RESET' || nextSnapshot.staff.activeSession) {
        setLastCompletedNote(null);
        setActionError(null);
      }
    });

    socket.on('demo:session-invalidated', () => {
      setDesktopStoredToken(null);
      setToken(null);
      setUser(null);
      setSnapshot(null);
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [token, user]);

  const handleWindowControl = useCallback((action: DesktopWindowAction) => {
    const bridge = window.oddformDesktop;
    if (bridge) {
      void bridge.window.control(action);
    }
  }, []);

  const handleManualLogin = async (email: string, password: string) => {
    const res = await desktopApi.login(email, password);
    setSessionNotice(null);
    setDesktopStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setActiveTab('home');
    setActionError(null);
    setLastCompletedNote(null);
  };

  const handleQuickLogin = async (accountId: DemoAccountId) => {
    const res = await desktopApi.quickLogin(accountId);
    setSessionNotice(null);
    setDesktopStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setActiveTab('home');
    setActionError(null);
    setLastCompletedNote(null);
  };

  const executeLogout = async () => {
    setLogoutConfirmOpen(false);
    const currentToken = token;
    socketRef.current?.disconnect();
    socketRef.current = null;
    setDesktopStoredToken(null);
    setToken(null);
    setUser(null);
    setSnapshot(null);
    setSocketConnected(false);
    setActionError(null);
    setLastCompletedNote(null);
    if (currentToken) {
      try {
        await desktopApi.logout(currentToken);
      } catch {
        // Already cleared locally
      }
    }
  };

  const handleLogout = async () => {
    if (snapshot?.staff.activeSession) {
      setLogoutConfirmOpen(true);
      return;
    }
    await executeLogout();
  };

  const handleRegisterArrival = async () => {
    if (!token || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    try {
      await desktopApi.registerArrival(token, 'Product Enquiry');
      const updated = await desktopApi.getStaffSnapshot(token);
      setSnapshot(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to register customer arrival.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAttendCustomer = async (visitId?: string) => {
    if (!token || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    setLastCompletedNote(null);
    try {
      const updated = await desktopApi.startCustomerSession(
        token,
        visitId ? { visitId } : undefined,
      );
      setSnapshot(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to start customer session.');
    } finally {
      setActionLoading(false);
    }
  };

  const handlePurposeChange = async (nextPurpose: string) => {
    if (!token || !activeSession) return;
    try {
      const updated = await desktopApi.updateSessionPurpose(token, nextPurpose);
      setSnapshot(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update visit purpose.');
    }
  };

  const openCompletionForm = () => {
    setOutcome('Purchased');
    setPurchaseAmount('');
    setLostReason('');
    setFollowUpRequired(false);
    setFollowUpDate('');
    setRemarks('');
    setCompleteModalOpen(true);
  };

  const handleConfirmCompleteSession = async () => {
    if (!token || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const parsedAmount =
        outcome === 'Purchased' && purchaseAmount.trim() !== ''
          ? Number(purchaseAmount)
          : null;
      const res = await desktopApi.completeCustomerSession(token, {
        visitPurpose: activeSession?.visitPurpose,
        serviceOutcome: outcome,
        purchaseAmount: parsedAmount !== null && Number.isFinite(parsedAmount) ? parsedAmount : null,
        unsuccessfulSaleReason: lostReason || null,
        followUpRequired: followUpRequired || outcome === 'Follow-up Required',
        followUpDate: (followUpRequired || outcome === 'Follow-up Required') && followUpDate ? followUpDate : null,
        remarks: remarks.trim() || undefined,
      });
      setSnapshot(res.snapshot);
      setCompleteModalOpen(false);
      setLastCompletedNote(
        `Completed #${res.completedSession.tokenNumber} (${formatTimer(
          res.completedSession.durationSeconds,
        )}) · ${res.completedSession.outcome ?? 'Done'}`,
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to complete customer session.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportPersonalExcel = async () => {
    if (!token || exportingExcel) return;
    setExportingExcel(true);
    setExportFeedback(null);
    try {
      const res = await desktopApi.exportPersonalExcel(token);
      if (res.saved) {
        setExportFeedback(`Saved ${res.filename}`);
      }
    } catch (err) {
      setExportFeedback(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExportingExcel(false);
    }
  };

  const handleStatusChange = async (nextStatus: 'AVAILABLE' | 'AWAY') => {
    if (!token || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const updated = await desktopApi.updateAvailability(token, nextStatus);
      setSnapshot(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setActionLoading(false);
    }
  };

  const navItems: BottomNavItem[] = useMemo(
    () => [
      { id: 'home', label: 'Counter', icon: <Home className="h-4 w-4" strokeWidth={1.65} /> },
      {
        id: 'activity',
        label: 'History',
        icon: <Activity className="h-4 w-4" strokeWidth={1.65} />,
      },
      {
        id: 'settings',
        label: 'Settings',
        icon: <Settings className="h-4 w-4" strokeWidth={1.65} />,
      },
    ],
    [],
  );

  const staff = snapshot?.staff;
  const activeSession = staff?.activeSession ?? null;

  return (
    <div className="h-full w-full p-1.5 select-none">
      <div className="glass-surface flex h-full w-full flex-col overflow-hidden rounded-[24px]">
        <TitleBar windowState={windowState} onControl={handleWindowControl} />

        {/* Unauthenticated: Compact Glassmorphic Login Screen */}
        {authChecking ? (
          <main className="flex flex-1 items-center justify-center p-4">
            <div className="w-full">
              <StartupLoaderCard
                compact
                extendedWait={startup.isExtendedWait}
                initialSubtitle="Restoring demonstration session..."
              />
            </div>
          </main>
        ) : !user || !token ? (
          <main className="flex-1 overflow-y-auto">
            <LoginScreen
              compact
              hideThemeToggle
              portalLabel="Staff Desktop Workspace"
              demoMode={config?.demoMode ?? false}
              quickAccessAccounts={config?.quickAccessAccounts ?? []}
              configLoading={startup.isConnecting}
              connectionExtendedWait={startup.isExtendedWait}
              connectionError={startup.error}
              sessionNotice={sessionNotice}
              onRetryConnection={() => {
                setSessionNotice(null);
                startup.retry();
              }}
              onManualLogin={handleManualLogin}
              onQuickLogin={handleQuickLogin}
            />
          </main>
        ) : user.role !== 'STAFF' ? (
          /* Admin or Manager signed in on desktop app -> guide to Web Portal */
          <main className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            <DemoBadge label="DEMONSTRATION MODE" />
            <GlassCard variant="primary" padding="md">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-[var(--text-primary)]">{user.name}</div>
                  <div className="text-xs text-[var(--text-secondary)]">{user.email}</div>
                </div>
                <StatusBadge label={user.role} tone="neutral" dot={false} />
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                The compact desktop application is designed for counter staff accounts (Staff 01 and
                Staff 02). Please open the full-size web portal to access the{' '}
                {user.role === 'ADMIN' ? 'Administrator' : 'Manager'} dashboard:
              </p>

              <div className="mt-2.5 flex items-center gap-1.5 rounded-[12px] border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] select-text">
                <ExternalLink className="h-3.5 w-3.5 text-[var(--accent-start)] shrink-0" />
                <span>
                  {ADMIN_PORTAL_URL}/{user.role === 'ADMIN' ? 'admin' : 'manager'}
                </span>
              </div>

              <Button
                variant="primary"
                size="md"
                className="mt-4 w-full"
                onClick={() => void handleLogout()}
                leftIcon={<LogOut className="h-4 w-4" strokeWidth={1.75} />}
              >
                Logout & Switch Account
              </Button>
            </GlassCard>
          </main>
        ) : (
          /* Authenticated Staff 01 / Staff 02 Workspace */
          <>
            <main className="flex-1 overflow-y-auto px-3.5 py-2 space-y-2">
              {/* Top Demo Mode + Live Sync Indicator */}
              <div className="flex items-center justify-between gap-2">
                <DemoBadge label="DEMONSTRATION MODE" />
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  {!isOnline ? (
                    <>
                      <WifiOff className="h-3.5 w-3.5 text-[var(--status-danger)]" strokeWidth={1.75} />
                      <span className="text-[var(--status-danger)]">Offline</span>
                    </>
                  ) : socketConnected ? (
                    <>
                      <Wifi className="h-3.5 w-3.5 text-[var(--status-positive)]" strokeWidth={1.75} />
                      <span>Synced</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-3.5 w-3.5 text-[var(--status-warning)]" strokeWidth={1.75} />
                      <span>Reconnecting...</span>
                    </>
                  )}
                </div>
              </div>

              {actionError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[12px] border border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{actionError}</span>
                </div>
              )}

              {activeTab === 'home' && (
                <>
                  {/* Staff & Counter Identity Card */}
                  <GlassCard variant="primary" padding="sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                          {staff?.counterLabel ?? user.assignedCounterLabel ?? 'Counter'} ·{' '}
                          {staff?.staffCode ?? user.staffCode ?? 'STAFF'}
                        </p>
                        <h1 className="text-base font-light tracking-[0.01em] text-[var(--text-primary)] truncate">
                          {staff?.name ?? user.name}
                        </h1>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <StatusBadge
                          label={availabilityLabel(staff?.availability ?? 'AVAILABLE')}
                          tone={availabilityTone(staff?.availability ?? 'AVAILABLE')}
                        />
                        <button
                          type="button"
                          onClick={() => void handleLogout()}
                          title="Logout"
                          aria-label="Logout"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        >
                          <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>

                    {/* Status Update Controls */}
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={actionLoading || Boolean(activeSession) || staff?.availability === 'AVAILABLE'}
                        onClick={() => void handleStatusChange('AVAILABLE')}
                        className={`h-7 rounded-full text-[11px] font-medium border transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          staff?.availability === 'AVAILABLE'
                            ? 'border-[var(--accent-start)] bg-[var(--bg-card-primary)] text-[var(--text-primary)]'
                            : 'border-[var(--border-glass-subtle)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Available
                      </button>
                      <button
                        type="button"
                        disabled={actionLoading || Boolean(activeSession) || staff?.availability === 'AWAY'}
                        onClick={() => void handleStatusChange('AWAY')}
                        className={`h-7 rounded-full text-[11px] font-medium border transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          staff?.availability === 'AWAY'
                            ? 'border-[var(--accent-start)] bg-[var(--bg-card-primary)] text-[var(--text-primary)]'
                            : 'border-[var(--border-glass-subtle)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Away
                      </button>
                    </div>
                  </GlassCard>

                  {/* Customer Session Workflow Card */}
                  <GlassCard variant="primary" padding="sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                        {activeSession ? 'Active Customer Session' : 'Customer Session'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] tabular-nums">
                        <Clock className="h-3.5 w-3.5" strokeWidth={1.65} />
                        {activeSession ? 'Live Timer' : 'Standby'}
                      </span>
                    </div>

                    {activeSession ? (
                      <>
                        <div className="mt-1.5 flex items-baseline justify-between">
                          <div>
                            <div className="text-lg font-light tracking-[0.02em] text-[var(--text-primary)] tabular-nums">
                              Token #{activeSession.tokenNumber}
                            </div>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              Started {formatTime(activeSession.startedAt)}
                            </p>
                          </div>
                          <div className="text-right">
                            <div className="text-xl font-light tracking-[0.04em] text-[var(--text-primary)] tabular-nums">
                              {formatElapsedSince(activeSession.startedAt, nowMs)}
                            </div>
                            <p className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                              Elapsed
                            </p>
                          </div>
                        </div>

                        {/* Visit Purpose Selector while attending */}
                        <div className="mt-2">
                          <label className="block text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)] mb-1">
                            Visit Purpose
                          </label>
                          <select
                            value={activeSession.visitPurpose}
                            onChange={(e) => void handlePurposeChange(e.target.value)}
                            className="w-full h-8 rounded-[10px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)]"
                          >
                            {(snapshot?.categories.visitPurposes ?? ['Product Enquiry', 'Product Purchase']).map(
                              (p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ),
                            )}
                          </select>
                        </div>

                        <Button
                          variant="primary"
                          size="md"
                          className="mt-2.5 w-full"
                          loading={actionLoading}
                          onClick={openCompletionForm}
                          leftIcon={<CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />}
                        >
                          Complete Customer Session
                        </Button>
                      </>
                    ) : (
                      <>
                        <div className="mt-1.5">
                          <div className="text-sm font-light text-[var(--text-primary)]">
                            {staff?.availability === 'AWAY'
                              ? 'Counter paused while Away'
                              : 'Ready to attend next customer'}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                            {lastCompletedNote ??
                              'Select a waiting customer or start a walk-in session.'}
                          </p>
                        </div>

                        {/* Waiting Queue Compact Strip */}
                        {(snapshot?.waitingQueue.length ?? 0) > 0 && (
                          <div className="mt-2 space-y-1">
                            <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                              Waiting Queue ({snapshot?.waitingQueue.length})
                            </div>
                            {snapshot?.waitingQueue.slice(0, 2).map((w) => (
                              <div
                                key={w.visitId}
                                className="flex items-center justify-between gap-2 rounded-[10px] bg-[var(--bg-card-secondary-glass)] px-2.5 py-1.5 text-[11px]"
                              >
                                <div className="min-w-0 truncate">
                                  <span className="font-medium text-[var(--text-primary)]">
                                    #{w.tokenNumber}
                                  </span>{' '}
                                  <span className="text-[var(--text-secondary)]">
                                    · {w.visitPurpose} ({formatElapsedSince(w.arrivalTime, nowMs)})
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  disabled={actionLoading || staff?.availability === 'AWAY'}
                                  onClick={() => void handleAttendCustomer(w.visitId)}
                                  className="rounded-full btn-primary-pill px-2.5 py-0.5 text-[10px] font-medium shrink-0 cursor-pointer disabled:opacity-50"
                                >
                                  Attend
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="mt-2.5 flex items-center gap-1.5">
                          <Button
                            variant="primary"
                            size="md"
                            className="flex-1"
                            loading={actionLoading}
                            disabled={staff?.availability === 'AWAY'}
                            onClick={() => void handleAttendCustomer()}
                            leftIcon={<PlayCircle className="h-4 w-4" strokeWidth={1.75} />}
                          >
                            Start Attending
                          </Button>
                          <Button
                            variant="secondary"
                            size="md"
                            loading={actionLoading}
                            onClick={() => void handleRegisterArrival()}
                            title="Register waiting customer arrival"
                            leftIcon={<UserPlus className="h-3.5 w-3.5" strokeWidth={1.75} />}
                          >
                            Arrival
                          </Button>
                        </div>
                      </>
                    )}
                  </GlassCard>

                  {/* Compact Stat Cards */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <GlassCard variant="secondary" padding="sm">
                      <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                        Served Today
                      </p>
                      <div className="mt-1 text-xl font-light text-[var(--text-primary)] tabular-nums">
                        {staff?.completedToday ?? 0}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {staff?.counterLabel ?? 'Counter'} total
                      </p>
                    </GlassCard>

                    <GlassCard variant="secondary" padding="sm">
                      <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                        Avg Session
                      </p>
                      <div className="mt-1 text-xl font-light text-[var(--text-primary)] tabular-nums">
                        {formatTimer(staff?.averageDurationSeconds ?? 0)}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">Minutes : Seconds</p>
                    </GlassCard>
                  </div>
                </>
              )}

              {activeTab === 'activity' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                        My Interactions &amp; Stats
                      </h2>
                      <span className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                        30d: {snapshot?.personalStats.totalHandled30Days ?? 0} handled ·{' '}
                        {snapshot?.personalStats.conversionRatePercent !== null &&
                        snapshot?.personalStats.conversionRatePercent !== undefined
                          ? `${snapshot.personalStats.conversionRatePercent}% conv`
                          : 'N/A'}
                      </span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={exportingExcel}
                      onClick={() => void handleExportPersonalExcel()}
                      leftIcon={<Download className="h-3 w-3" strokeWidth={1.75} />}
                    >
                      Excel
                    </Button>
                  </div>
                  {exportFeedback && (
                    <div className="rounded-[10px] bg-[var(--bg-card-secondary-glass)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]">
                      {exportFeedback}
                    </div>
                  )}
                  {(snapshot?.history ?? []).length === 0 ? (
                    <GlassCard variant="secondary" padding="sm">
                      <p className="text-xs text-[var(--text-secondary)]">
                        No activity recorded yet.
                      </p>
                    </GlassCard>
                  ) : (
                    (snapshot?.history ?? []).map((entry) => (
                      <GlassCard key={entry.id} variant="secondary" padding="sm">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[var(--text-primary)]">
                              {entry.message}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                              {formatTime(entry.timestamp)}
                            </div>
                          </div>
                          {entry.durationSeconds !== undefined && (
                            <span className="text-xs font-medium text-[var(--status-positive)] tabular-nums shrink-0">
                              {formatTimer(entry.durationSeconds)}
                            </span>
                          )}
                        </div>
                      </GlassCard>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="space-y-3">
                  <GlassCard variant="primary" padding="md">
                    <h2 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Appearance
                    </h2>
                    <p className="mt-1 mb-3 text-xs text-[var(--text-secondary)]">
                      Switches instantly without interrupting active sessions or timers.
                    </p>
                    <ThemeSelector />
                  </GlassCard>

                  <GlassCard variant="secondary" padding="md">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                          Desktop Window
                        </h3>
                        <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                          {windowState
                            ? `${windowState.bounds.width}×${windowState.bounds.height} @ (${windowState.bounds.x}, ${windowState.bounds.y}) · DPI ${Math.round(windowState.bounds.scaleFactor * 100)}%`
                            : 'Running in browser preview'}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleWindowControl('restore-compact')}
                      >
                        Dock
                      </Button>
                    </div>
                  </GlassCard>

                  <GlassCard variant="secondary" padding="md">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                          Centralized API
                        </h3>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {health
                            ? `Connected · v${health.version}`
                            : healthError ?? 'Not checked'}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={healthLoading}
                        onClick={() => void fetchHealth()}
                        leftIcon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      >
                        Check
                      </Button>
                    </div>
                  </GlassCard>

                  <Button
                    variant="secondary"
                    size="md"
                    className="w-full"
                    onClick={() => void handleLogout()}
                    leftIcon={<LogOut className="h-4 w-4" strokeWidth={1.75} />}
                  >
                    Logout ({user.name})
                  </Button>
                </div>
              )}
            </main>

            <footer className="px-3.5 pb-2.5 pt-1">
              <BottomNav
                items={navItems}
                activeId={activeTab}
                onSelect={(id) => setActiveTab(id as NavTab)}
              />
            </footer>
          </>
        )}
      </div>

      {/* Compact Session Completion Modal (Phase 5) */}
      <ModalDialog
        open={completeModalOpen}
        onClose={() => setCompleteModalOpen(false)}
        title="Complete Interaction"
        subtitle={
          activeSession
            ? `Token #${activeSession.tokenNumber} · ${activeSession.visitPurpose}`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setCompleteModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={actionLoading}
              onClick={() => void handleConfirmCompleteSession()}
            >
              Confirm Complete
            </Button>
          </>
        }
      >
        <div className="space-y-2.5 text-xs">
          <div>
            <label className="block text-[10px] uppercase text-[var(--text-secondary)] mb-1">
              Service Outcome
            </label>
            <select
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              className="w-full h-8 rounded-[10px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)]"
            >
              {(snapshot?.categories.serviceOutcomes ?? ['Purchased', 'Enquiry Only', 'Service Completed']).map(
                (o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ),
              )}
            </select>
          </div>

          {outcome === 'Purchased' && (
            <div>
              <label className="block text-[10px] uppercase text-[var(--text-secondary)] mb-1">
                Purchase Amount (₹ INR, Optional)
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 8500"
                value={purchaseAmount}
                onChange={(e) => setPurchaseAmount(e.target.value)}
                className="w-full h-8 rounded-[10px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)]"
              />
            </div>
          )}

          {outcome !== 'Purchased' && outcome !== 'Service Completed' && outcome !== 'Complaint Resolved' && (
            <div>
              <label className="block text-[10px] uppercase text-[var(--text-secondary)] mb-1">
                Unsuccessful Sale Reason (Optional)
              </label>
              <select
                value={lostReason}
                onChange={(e) => setLostReason(e.target.value)}
                className="w-full h-8 rounded-[10px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)]"
              >
                <option value="">None / Select reason</option>
                {(snapshot?.categories.unsuccessfulSaleReasons ?? ['Product Unavailable', 'Price Concern']).map(
                  (r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ),
                )}
              </select>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={followUpRequired || outcome === 'Follow-up Required'}
              onChange={(e) => setFollowUpRequired(e.target.checked)}
              className="accent-[var(--accent-start)]"
            />
            <span>Follow-up Required</span>
          </label>

          {(followUpRequired || outcome === 'Follow-up Required') && (
            <input
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              className="w-full h-8 rounded-[10px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)]"
            />
          )}

          <div>
            <label className="block text-[10px] uppercase text-[var(--text-secondary)] mb-1">
              Remarks (Optional)
            </label>
            <input
              type="text"
              placeholder="Brief note..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="w-full h-8 rounded-[10px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)]"
            />
          </div>
        </div>
      </ModalDialog>

      <ModalDialog
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        title="Active Session In Progress"
        subtitle={
          activeSession ? `Token #${activeSession.tokenNumber} is still active` : undefined
        }
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setLogoutConfirmOpen(false)}>
              Stay Signed In
            </Button>
            <Button variant="primary" size="sm" onClick={() => void executeLogout()}>
              Sign Out Anyway
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          You have an active customer session running. If you sign out now, the live session will
          remain open on the server until you sign back in and complete it.
        </p>
      </ModalDialog>
    </div>
  );
};
