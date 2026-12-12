import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Database,
  History,
  LayoutGrid,
  LogOut,
  MonitorSmartphone,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Table2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  Button,
  DemoBadge,
  GlassCard,
  Input,
  ModalDialog,
  StatusBadge,
  ThemeSelector,
  ThemeToggle,
} from '@oddform/ui';
import type {
  AnalyticsFilterParams,
  DemoAdminSystemInfo,
  DemoUser,
  DemoWorkspaceSnapshot,
  HealthResponse,
} from '@oddform/types';
import { API_BASE_URL, webApi } from '../api';
import { BusinessIntelligenceView } from './BusinessIntelligenceView';
import { CustomerActivityReportsPage } from './CustomerActivityReportsPage';
import {
  availabilityLabel,
  availabilityTone,
  counterTone,
  formatDuration,
  formatElapsedSince,
  formatTime,
} from '../utils/format';

type AdminSection =
  | 'overview'
  | 'activity-reports'
  | 'reports'
  | 'staff'
  | 'counters'
  | 'history'
  | 'settings';

export interface AdminWorkspaceProps {
  user: DemoUser;
  token: string;
  snapshot: DemoWorkspaceSnapshot | null;
  socketConnected: boolean;
  liveSyncNonce: number;
  onRefreshSnapshot: () => Promise<void>;
  onResetComplete: (snapshot: DemoWorkspaceSnapshot) => void;
  onLogout: () => Promise<void>;
}

const NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'activity-reports', label: 'Customer Activity & Reports', icon: Table2 },
  { id: 'reports', label: 'Analytics & BI', icon: BarChart3 },
  { id: 'staff', label: 'Staff', icon: Users },
  { id: 'counters', label: 'Counters', icon: MonitorSmartphone },
  { id: 'history', label: 'Activity History', icon: History },
  { id: 'settings', label: 'System Settings', icon: Settings },
];

export const AdminWorkspace: React.FC<AdminWorkspaceProps> = ({
  user,
  token,
  snapshot,
  socketConnected,
  liveSyncNonce,
  onRefreshSnapshot,
  onResetComplete,
  onLogout,
}) => {
  const [activeSection, setActiveSection] = useState<AdminSection>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [sharedFilters, setSharedFilters] = useState<AnalyticsFilterParams>({
    datePreset: 'last_30_days',
  });
  const [newPurposeInput, setNewPurposeInput] = useState('');
  const [savingCategories, setSavingCategories] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [systemInfo, setSystemInfo] = useState<DemoAdminSystemInfo | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Live 1-second tick for active customer session timers
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadAdminExtras = useCallback(async () => {
    try {
      const [h, sys] = await Promise.all([
        webApi.getHealth(),
        webApi.getAdminSystemInfo(token),
      ]);
      setHealth(h);
      setSystemInfo(sys);
    } catch {
      // Handled gracefully in UI
    }
  }, [token]);

  useEffect(() => {
    void loadAdminExtras();
  }, [loadAdminExtras, snapshot?.resetCount]);

  const handleSync = async () => {
    setRefreshing(true);
    setSyncError(null);
    try {
      await Promise.all([onRefreshSnapshot(), loadAdminExtras()]);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to sync with centralized backend server.',
      );
    } finally {
      setRefreshing(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    setResetError(null);
    try {
      const updated = await webApi.resetDemoData(token);
      onResetComplete(updated);
      setResetModalOpen(false);
      await loadAdminExtras();
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Failed to reset demonstration data.');
    } finally {
      setResetting(false);
    }
  };

  const staffList = useMemo(() => snapshot?.staff ?? [], [snapshot]);
  const counterList = useMemo(() => snapshot?.counters ?? [], [snapshot]);
  const activeSessions = useMemo(() => snapshot?.activeSessions ?? [], [snapshot]);
  const historyList = useMemo(() => snapshot?.history ?? [], [snapshot]);
  const summary = snapshot?.summary;

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return staffList;
    return staffList.filter(
      (member) =>
        member.name.toLowerCase().includes(q) ||
        member.staffCode.toLowerCase().includes(q) ||
        member.counterLabel.toLowerCase().includes(q),
    );
  }, [searchQuery, staffList]);

  return (
    <div className="min-h-screen w-full p-4 md:p-6 bg-[var(--bg-outer)] text-[var(--text-primary)]">
      <div className="glass-surface mx-auto flex min-h-[calc(100vh-3rem)] max-w-6xl overflow-hidden rounded-[26px]">
        {/* Restrained Frosted Sidebar */}
        <aside className="hidden md:flex w-60 shrink-0 flex-col justify-between border-r border-[var(--border-divider)] p-4">
          <div>
            <div className="flex items-center gap-2.5 px-2 py-1">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium text-white shrink-0"
                style={{ background: 'var(--accent-gradient)' }}
                aria-hidden="true"
              >
                OF
              </div>
              <div>
                <div className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--text-primary)]">
                  ODDFORM
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">Administrator Portal</div>
              </div>
            </div>

            <nav aria-label="Administrator sections" className="mt-7 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-sm transition-all duration-150 cursor-pointer ${
                      active
                        ? 'glass-card-primary text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.65} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2.5">
            <GlassCard variant="secondary" padding="sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-start)]" strokeWidth={1.75} />
                  <span className="truncate">{user.name}</span>
                </div>
                <span className="rounded-full border border-[var(--border-glass-subtle)] px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                  {user.role}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)] truncate">{user.email}</p>
              <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                {socketConnected ? (
                  <>
                    <Wifi className="h-3 w-3 text-[var(--status-positive)]" strokeWidth={1.75} />
                    <span>Live Socket Sync</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3 w-3 text-[var(--status-warning)]" strokeWidth={1.75} />
                    <span>Reconnecting...</span>
                  </>
                )}
              </div>
            </GlassCard>

            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => void onLogout()}
              leftIcon={<LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />}
            >
              Logout
            </Button>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex flex-1 flex-col min-w-0">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-divider)] px-6 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <h1 className="text-xl font-light tracking-[0.02em] text-[var(--text-primary)]">
                  {NAV_ITEMS.find((item) => item.id === activeSection)?.label ?? 'Overview'}
                </h1>
                <p className="text-xs text-[var(--text-secondary)]">
                  Full administrative visibility · Synchronized via centralized Socket.IO backend
                </p>
              </div>
              <DemoBadge label="DEMONSTRATION MODE" />
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDiagnosticsOpen(true);
                  void loadAdminExtras();
                }}
                leftIcon={<Activity className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                Health
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={refreshing}
                onClick={() => void handleSync()}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                Sync
              </Button>
              <ThemeToggle />
              <Button
                variant="ghost"
                size="sm"
                className="md:hidden"
                onClick={() => void onLogout()}
                leftIcon={<LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                Logout
              </Button>
            </div>
          </header>

          {/* Mobile section selector */}
          <div className="flex md:hidden gap-1.5 overflow-x-auto border-b border-[var(--border-divider)] px-4 py-2.5">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activeSection === item.id ? 'btn-primary-pill' : 'btn-secondary-pill'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <main className="flex-1 overflow-y-auto p-6 space-y-5">
            {syncError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-[14px] border border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-4 py-2.5 text-xs text-[var(--status-danger)]"
              >
                <span>{syncError}</span>
                <button
                  type="button"
                  onClick={() => setSyncError(null)}
                  className="underline cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {!snapshot && activeSection !== 'settings' && (
              <GlassCard variant="secondary" padding="md">
                <p className="text-xs text-[var(--text-secondary)]">
                  Synchronizing live workspace state from centralized backend...
                </p>
              </GlassCard>
            )}

            {activeSection === 'overview' && (
              <>
                {/* Top KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                  <GlassCard variant="primary" padding="md">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Total Staff
                    </p>
                    <div className="mt-1.5 text-2xl font-light text-[var(--text-primary)] tabular-nums">
                      {summary?.totalStaff ?? 0}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">Demo roster</p>
                  </GlassCard>

                  <GlassCard variant="primary" padding="md">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Available Staff
                    </p>
                    <div className="mt-1.5 text-2xl font-light text-[var(--status-positive)] tabular-nums">
                      {summary?.availableStaff ?? 0}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">Ready at counter</p>
                  </GlassCard>

                  <GlassCard variant="primary" padding="md">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Busy Staff
                    </p>
                    <div className="mt-1.5 text-2xl font-light text-[var(--status-warning)] tabular-nums">
                      {summary?.busyStaff ?? 0}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">Attending now</p>
                  </GlassCard>

                  <GlassCard variant="primary" padding="md">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Active Counters
                    </p>
                    <div className="mt-1.5 text-2xl font-light text-[var(--text-primary)] tabular-nums">
                      {summary?.activeCounters ?? 0}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      {summary?.busyCounters ?? 0} busy
                    </p>
                  </GlassCard>

                  <GlassCard variant="primary" padding="md">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Attended Today
                    </p>
                    <div className="mt-1.5 text-2xl font-light text-[var(--text-primary)] tabular-nums">
                      {summary?.customersAttendedToday ?? 0}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      Avg {formatDuration(summary?.averageDurationSeconds ?? 0)}
                    </p>
                  </GlassCard>

                  <GlassCard variant="primary" padding="md">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Active Sessions
                    </p>
                    <div className="mt-1.5 text-2xl font-light text-[var(--accent-start)] tabular-nums">
                      {summary?.activeSessionsCount ?? 0}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">Live timers</p>
                  </GlassCard>
                </div>

                {/* Live Active Customer Sessions Banner */}
                <GlassCard variant="primary" padding="md">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div>
                      <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                        Active Customer Sessions
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Real-time timers synchronized with Staff 01 and Staff 02 desktop stations
                      </p>
                    </div>
                    <StatusBadge
                      label={activeSessions.length > 0 ? `${activeSessions.length} Live` : 'Idle'}
                      tone={activeSessions.length > 0 ? 'warning' : 'neutral'}
                    />
                  </div>

                  {activeSessions.length === 0 ? (
                    <div className="rounded-[14px] border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] px-4 py-4 text-xs text-[var(--text-secondary)]">
                      No active customer sessions right now. Start a session from Staff 01 or Staff 02
                      desktop workspace to observe live updates.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {activeSessions.map((session) => (
                        <div
                          key={session.sessionId}
                          className="glass-card-secondary flex items-center justify-between rounded-[16px] px-4 py-3"
                        >
                          <div>
                            <div className="text-sm font-medium text-[var(--text-primary)]">
                              {session.counterLabel} · Token #{session.tokenNumber}
                            </div>
                            <div className="text-xs text-[var(--text-secondary)]">
                              {session.staffName} · Started {formatTime(session.startedAt)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="inline-flex items-center gap-1.5 text-lg font-light text-[var(--text-primary)] tabular-nums">
                              <Clock className="h-3.5 w-3.5 text-[var(--accent-start)]" strokeWidth={1.75} />
                              {formatElapsedSince(session.startedAt, nowMs)}
                            </div>
                            <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--status-warning)]">
                              In Progress
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </GlassCard>

                {/* Staff Table + Counter Status */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <GlassCard variant="primary" padding="md" className="lg:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <div>
                        <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                          Live Staff Roster
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          Centralized demonstration state
                        </p>
                      </div>
                      <div className="w-56">
                        <Input
                          placeholder="Filter staff or counter..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          leftIcon={<Search className="h-3.5 w-3.5" strokeWidth={1.75} />}
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border-divider)] text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                            <th className="py-2.5 pr-3 font-medium">Staff</th>
                            <th className="py-2.5 px-3 font-medium">Counter</th>
                            <th className="py-2.5 px-3 font-medium">Status</th>
                            <th className="py-2.5 px-3 font-medium">Active Timer</th>
                            <th className="py-2.5 px-3 font-medium text-right">Served</th>
                            <th className="py-2.5 pl-3 font-medium text-right">Avg Time</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-divider)] text-sm">
                          {filteredStaff.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="py-6 text-center text-xs text-[var(--text-secondary)]"
                              >
                                {searchQuery.trim()
                                  ? `No staff members match "${searchQuery.trim()}".`
                                  : 'No staff records available.'}
                              </td>
                            </tr>
                          ) : (
                            filteredStaff.map((member) => (
                              <tr key={member.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                                <td className="py-3 pr-3">
                                  <div className="font-medium text-[var(--text-primary)]">
                                    {member.name}
                                  </div>
                                  <div className="text-[11px] text-[var(--text-secondary)]">
                                    {member.staffCode} · {member.email}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-xs text-[var(--text-secondary)]">
                                  {member.counterLabel}
                                </td>
                                <td className="py-3 px-3">
                                  <StatusBadge
                                    label={availabilityLabel(member.availability)}
                                    tone={availabilityTone(member.availability)}
                                  />
                                </td>
                                <td className="py-3 px-3 text-xs tabular-nums text-[var(--text-primary)]">
                                  {member.activeSession
                                    ? `${member.activeSession.tokenNumber} (${formatElapsedSince(
                                        member.activeSession.startedAt,
                                        nowMs,
                                      )})`
                                    : '—'}
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums text-[var(--text-primary)]">
                                  {member.completedToday}
                                </td>
                                <td className="py-3 pl-3 text-right tabular-nums text-xs text-[var(--text-secondary)]">
                                  {formatDuration(member.averageDurationSeconds)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </GlassCard>

                  <GlassCard variant="secondary" padding="md">
                    <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Live Counter Status
                    </h2>
                    <div className="mt-3.5 space-y-2.5">
                      {counterList.map((counter) => (
                        <div
                          key={counter.id}
                          className="glass-card-primary rounded-[14px] px-3.5 py-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="text-sm font-medium text-[var(--text-primary)]">
                                {counter.label}
                              </div>
                              <div className="text-xs text-[var(--text-secondary)]">
                                {counter.assignedStaffName}
                              </div>
                            </div>
                            <StatusBadge
                              label={counter.status}
                              tone={counterTone(counter.status)}
                            />
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                            <span>Served today: {counter.servedToday}</span>
                            {counter.activeSession ? (
                              <span className="text-[var(--text-primary)] font-medium">
                                #{counter.activeSession.tokenNumber} ·{' '}
                                {formatElapsedSince(counter.activeSession.startedAt, nowMs)}
                              </span>
                            ) : (
                              <span>No active session</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </GlassCard>
                </div>
              </>
            )}

            {activeSection === 'staff' && (
              <GlassCard variant="primary" padding="lg">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-sm font-medium text-[var(--text-primary)]">
                      Staff Management Preview
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      Demonstration staff accounts and live operational telemetry. Production CRUD
                      workflows will connect to the finalized PostgreSQL schema in Phase Two.
                    </p>
                  </div>
                  <DemoBadge label="Demo Staff Roster" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {staffList.map((member) => (
                    <GlassCard key={member.id} variant="secondary" padding="md">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-base font-medium text-[var(--text-primary)]">
                            {member.name}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)]">
                            {member.email} · {member.staffCode}
                          </div>
                        </div>
                        <StatusBadge
                          label={availabilityLabel(member.availability)}
                          tone={availabilityTone(member.availability)}
                        />
                      </div>

                      <dl className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-[12px] bg-[var(--bg-card-primary-glass)] px-3 py-2">
                          <dt className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                            Assigned Counter
                          </dt>
                          <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                            {member.counterLabel}
                          </dd>
                        </div>
                        <div className="rounded-[12px] bg-[var(--bg-card-primary-glass)] px-3 py-2">
                          <dt className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                            Served Today
                          </dt>
                          <dd className="mt-0.5 font-medium text-[var(--text-primary)] tabular-nums">
                            {member.completedToday}
                          </dd>
                        </div>
                        <div className="rounded-[12px] bg-[var(--bg-card-primary-glass)] px-3 py-2">
                          <dt className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                            Avg Session Duration
                          </dt>
                          <dd className="mt-0.5 font-medium text-[var(--text-primary)] tabular-nums">
                            {formatDuration(member.averageDurationSeconds)}
                          </dd>
                        </div>
                        <div className="rounded-[12px] bg-[var(--bg-card-primary-glass)] px-3 py-2">
                          <dt className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                            Active Session
                          </dt>
                          <dd className="mt-0.5 font-medium text-[var(--text-primary)] tabular-nums">
                            {member.activeSession
                              ? `#${member.activeSession.tokenNumber} (${formatElapsedSince(
                                  member.activeSession.startedAt,
                                  nowMs,
                                )})`
                              : 'None'}
                          </dd>
                        </div>
                      </dl>
                    </GlassCard>
                  ))}
                </div>
              </GlassCard>
            )}

            {activeSection === 'counters' && (
              <GlassCard variant="primary" padding="lg">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-sm font-medium text-[var(--text-primary)]">
                      Counter Management Preview
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      Live counter allocation and session state synchronized from connected desktop stations.
                    </p>
                  </div>
                  <DemoBadge label="Live Counters" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {counterList.map((counter) => (
                    <GlassCard key={counter.id} variant="secondary" padding="md">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-base font-medium text-[var(--text-primary)]">
                            {counter.label}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Assigned: {counter.assignedStaffName}
                          </p>
                        </div>
                        <StatusBadge label={counter.status} tone={counterTone(counter.status)} />
                      </div>

                      <div className="mt-4 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[var(--text-secondary)]">Customers Served Today</span>
                          <span className="font-medium text-[var(--text-primary)] tabular-nums">
                            {counter.servedToday}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[var(--text-secondary)]">Current Session</span>
                          <span className="font-medium text-[var(--text-primary)] tabular-nums">
                            {counter.activeSession
                              ? `Token #${counter.activeSession.tokenNumber} · ${formatElapsedSince(
                                  counter.activeSession.startedAt,
                                  nowMs,
                                )}`
                              : 'Idle'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[var(--text-secondary)]">Last Updated</span>
                          <span className="text-[var(--text-secondary)] tabular-nums">
                            {formatTime(counter.lastUpdatedAt)}
                          </span>
                        </div>
                      </div>
                    </GlassCard>
                  ))}
                </div>
              </GlassCard>
            )}

            {activeSection === 'history' && (
              <GlassCard variant="primary" padding="lg">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-sm font-medium text-[var(--text-primary)]">
                      Centralized Activity History
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      Real-time chronological audit trail across all demonstration accounts.
                    </p>
                  </div>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {historyList.length} events
                  </span>
                </div>

                <div className="space-y-2">
                  {historyList.length === 0 ? (
                    <p className="text-xs text-[var(--text-secondary)]">
                      No activity events recorded yet.
                    </p>
                  ) : (
                    historyList.map((entry) => (
                      <div
                        key={entry.id}
                        className="glass-card-secondary flex flex-wrap items-center justify-between gap-2 rounded-[14px] px-4 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-sm text-[var(--text-primary)]">{entry.message}</div>
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            {entry.actorName} ({entry.actorRole})
                            {entry.counterLabel ? ` · ${entry.counterLabel}` : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs text-[var(--text-secondary)] tabular-nums">
                            {formatTime(entry.timestamp)}
                          </div>
                          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                            {entry.type.replace(/_/g, ' ')}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </GlassCard>
            )}

            {activeSection === 'activity-reports' && (
              <CustomerActivityReportsPage
                token={token}
                filters={sharedFilters}
                onFiltersChange={setSharedFilters}
                onClearFilters={() => setSharedFilters({ datePreset: 'last_30_days' })}
                categories={snapshot?.categories}
                socketConnected={socketConnected}
                liveSyncNonce={liveSyncNonce}
                nowMs={nowMs}
              />
            )}

            {activeSection === 'reports' && (
              <BusinessIntelligenceView
                token={token}
                filters={sharedFilters}
                onFiltersChange={setSharedFilters}
                onClearFilters={() => setSharedFilters({ datePreset: 'last_30_days' })}
                categories={snapshot?.categories}
                liveSyncNonce={liveSyncNonce}
              />
            )}

            {activeSection === 'settings' && (
              <div className="space-y-4">
                <GlassCard variant="primary" padding="lg">
                  <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    Configurable Visit Purpose Categories
                  </h2>
                  <p className="mt-1 mb-3 text-xs text-[var(--text-secondary)]">
                    Administrators can customize visit purpose options synchronized across Staff
                    Desktop, Android Mobile, and Reporting filters.
                  </p>
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {(snapshot?.categories.visitPurposes ?? []).map((purpose) => (
                      <span
                        key={purpose}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                      >
                        <span>{purpose}</span>
                        {(snapshot?.categories.visitPurposes.length ?? 0) > 1 && (
                          <button
                            type="button"
                            disabled={savingCategories}
                            onClick={async () => {
                              if (!snapshot?.categories) return;
                              setSavingCategories(true);
                              try {
                                await webApi.updateCategories(token, {
                                  ...snapshot.categories,
                                  visitPurposes: snapshot.categories.visitPurposes.filter(
                                    (p) => p !== purpose,
                                  ),
                                });
                                await onRefreshSnapshot();
                              } finally {
                                setSavingCategories(false);
                              }
                            }}
                            className="text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                            aria-label={`Remove ${purpose}`}
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 max-w-md">
                    <Input
                      placeholder="Add new visit purpose..."
                      value={newPurposeInput}
                      onChange={(e) => setNewPurposeInput(e.target.value)}
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      loading={savingCategories}
                      disabled={!newPurposeInput.trim() || !snapshot?.categories}
                      onClick={async () => {
                        if (!snapshot?.categories || !newPurposeInput.trim()) return;
                        setSavingCategories(true);
                        try {
                          await webApi.updateCategories(token, {
                            ...snapshot.categories,
                            visitPurposes: [
                              ...snapshot.categories.visitPurposes,
                              newPurposeInput.trim(),
                            ],
                          });
                          setNewPurposeInput('');
                          await onRefreshSnapshot();
                        } finally {
                          setSavingCategories(false);
                        }
                      }}
                    >
                      Add
                    </Button>
                  </div>
                </GlassCard>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <GlassCard variant="primary" padding="lg">
                    <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Appearance Theme
                    </h2>
                    <p className="mt-1 mb-4 text-xs text-[var(--text-secondary)]">
                      Light Mode (Silver Frosted Glass), Dark Mode (Graphite Smoked Glass), or System
                      Default.
                    </p>
                    <ThemeSelector />
                  </GlassCard>

                  <GlassCard variant="secondary" padding="lg">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Database className="h-4 w-4 text-[var(--accent-start)]" strokeWidth={1.65} />
                        <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                          Demonstration Data Store
                        </h2>
                      </div>
                      <DemoBadge label="Admin Only" />
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {systemInfo?.persistenceNotice ??
                        'Demonstration state is stored in memory on the centralized backend and resets on server restart.'}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-divider)] pt-3.5">
                      <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                        Resets this run: {systemInfo?.resetCount ?? snapshot?.resetCount ?? 0}
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setResetError(null);
                          setResetModalOpen(true);
                        }}
                        leftIcon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      >
                        Reset Demo Data
                      </Button>
                    </div>
                  </GlassCard>
                </div>

                {/* Admin-only Security & RBAC Matrix Preview */}
                {systemInfo && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <GlassCard variant="primary" padding="lg">
                      <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                        Seeded Demonstration Accounts
                      </h2>
                      <p className="mt-1 mb-3 text-xs text-[var(--text-secondary)]">
                        Passwords stored as salted scrypt hashes ({systemInfo.passwordHashingAlgorithm}).
                      </p>
                      <div className="space-y-2">
                        {systemInfo.accounts.map((acc) => (
                          <div
                            key={acc.id}
                            className="glass-card-secondary flex items-center justify-between rounded-[12px] px-3 py-2 text-xs"
                          >
                            <div>
                              <div className="font-medium text-[var(--text-primary)]">{acc.name}</div>
                              <div className="text-[var(--text-secondary)]">
                                {acc.email}
                                {acc.assignedCounterLabel ? ` · ${acc.assignedCounterLabel}` : ''}
                              </div>
                            </div>
                            <StatusBadge label={acc.role} tone="neutral" dot={false} />
                          </div>
                        ))}
                      </div>
                    </GlassCard>

                    <GlassCard variant="primary" padding="lg">
                      <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                        Backend-Enforced RBAC Matrix
                      </h2>
                      <p className="mt-1 mb-3 text-xs text-[var(--text-secondary)]">
                        Active sessions: {systemInfo.activeAuthSessions} · Connected sockets:{' '}
                        {systemInfo.connectedSockets}
                      </p>
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border-divider)] text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                            <th className="py-2 pr-2 font-medium">Capability</th>
                            <th className="py-2 px-2 text-center font-medium">Admin</th>
                            <th className="py-2 px-2 text-center font-medium">Manager</th>
                            <th className="py-2 pl-2 text-center font-medium">Staff</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-divider)]">
                          {systemInfo.rbacMatrix.map((row) => (
                            <tr key={row.capability}>
                              <td className="py-2 pr-2 text-[var(--text-primary)]">{row.capability}</td>
                              <td className="py-2 px-2 text-center text-[var(--text-secondary)]">
                                {row.admin ? 'Yes' : '—'}
                              </td>
                              <td className="py-2 px-2 text-center text-[var(--text-secondary)]">
                                {row.manager ? 'Yes' : '—'}
                              </td>
                              <td className="py-2 pl-2 text-center text-[var(--text-secondary)]">
                                {row.staff ? 'Yes' : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </GlassCard>
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      </div>

      {/* System Health Modal */}
      <ModalDialog
        open={diagnosticsOpen}
        onClose={() => setDiagnosticsOpen(false)}
        title="Centralized System Health"
        subtitle={`Live response from ${API_BASE_URL}/api/health`}
        footer={
          <Button variant="secondary" size="sm" onClick={() => setDiagnosticsOpen(false)}>
            Close
          </Button>
        }
      >
        {health ? (
          <pre className="overflow-x-auto rounded-[14px] border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] p-3 text-xs text-[var(--text-primary)] tabular-nums">
            {JSON.stringify(health, null, 2)}
          </pre>
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">Loading backend health...</p>
        )}
      </ModalDialog>

      {/* Admin-Only Reset Demo Data Confirmation Modal */}
      <ModalDialog
        open={resetModalOpen}
        onClose={() => !resetting && setResetModalOpen(false)}
        title="Reset Demonstration Data"
        subtitle="Administrator-only action"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={resetting}
              onClick={() => setResetModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={resetting}
              onClick={() => void handleConfirmReset()}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />}
            >
              Confirm Reset
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-[var(--text-secondary)]">
          <div className="flex items-start gap-2.5 rounded-[14px] border border-[var(--status-warning)] bg-[var(--status-warning-bg)] p-3 text-[var(--status-warning)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>
              This will clear all active customer sessions, restore Staff 01 and Staff 02 to
              Available, reset counter totals to their initial seeded values, and broadcast the
              reset to all connected workspaces.
            </span>
          </div>
          {resetError && <p className="text-[var(--status-danger)]">{resetError}</p>}
        </div>
      </ModalDialog>
    </div>
  );
};
