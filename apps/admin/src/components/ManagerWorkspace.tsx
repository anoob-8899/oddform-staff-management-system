import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  History,
  LayoutGrid,
  Lock,
  LogOut,
  RefreshCw,
  Settings,
  Table2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  Button,
  DemoBadge,
  GlassCard,
  StatusBadge,
  ThemeSelector,
  ThemeToggle,
} from '@oddform/ui';
import type { AnalyticsFilterParams, DemoUser, DemoWorkspaceSnapshot } from '@oddform/types';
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

type ManagerSection =
  | 'operations'
  | 'activity-reports'
  | 'analytics'
  | 'sessions'
  | 'performance'
  | 'history'
  | 'settings';

export interface ManagerWorkspaceProps {
  user: DemoUser;
  token: string;
  snapshot: DemoWorkspaceSnapshot | null;
  socketConnected: boolean;
  liveSyncNonce: number;
  onRefreshSnapshot: () => Promise<void>;
  onLogout: () => Promise<void>;
}

const MANAGER_NAV: Array<{
  id: ManagerSection;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'operations', label: 'Live Operations', icon: LayoutGrid },
  { id: 'activity-reports', label: 'Customer Activity & Reports', icon: Table2 },
  { id: 'analytics', label: 'Analytics & BI', icon: BarChart3 },
  { id: 'sessions', label: 'Active Sessions', icon: Activity },
  { id: 'performance', label: 'Staff Performance', icon: Users },
  { id: 'history', label: 'Activity History', icon: History },
  { id: 'settings', label: 'Appearance', icon: Settings },
];

export const ManagerWorkspace: React.FC<ManagerWorkspaceProps> = ({
  user,
  token,
  snapshot,
  socketConnected,
  liveSyncNonce,
  onRefreshSnapshot,
  onLogout,
}) => {
  const [activeSection, setActiveSection] = useState<ManagerSection>('operations');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [sharedFilters, setSharedFilters] = useState<AnalyticsFilterParams>({
    datePreset: 'last_30_days',
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleSync = async () => {
    setRefreshing(true);
    setSyncError(null);
    try {
      await onRefreshSnapshot();
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to sync with centralized backend server.',
      );
    } finally {
      setRefreshing(false);
    }
  };

  const staffList = useMemo(() => snapshot?.staff ?? [], [snapshot]);
  const counterList = useMemo(() => snapshot?.counters ?? [], [snapshot]);
  const activeSessions = useMemo(() => snapshot?.activeSessions ?? [], [snapshot]);
  const historyList = useMemo(() => snapshot?.history ?? [], [snapshot]);
  const summary = snapshot?.summary;

  return (
    <div className="min-h-screen w-full p-4 md:p-6 bg-[var(--bg-outer)] text-[var(--text-primary)]">
      <div className="glass-surface mx-auto flex min-h-[calc(100vh-3rem)] max-w-6xl overflow-hidden rounded-[26px]">
        {/* Manager Sidebar */}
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
                <div className="text-[11px] text-[var(--text-secondary)]">Manager Portal</div>
              </div>
            </div>

            <nav aria-label="Manager sections" className="mt-7 space-y-1">
              {MANAGER_NAV.map((item) => {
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
                  <Users className="h-3.5 w-3.5 text-[var(--accent-start)]" strokeWidth={1.75} />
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

        {/* Main Content */}
        <div className="flex flex-1 flex-col min-w-0">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-divider)] px-6 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <h1 className="text-xl font-light tracking-[0.02em] text-[var(--text-primary)]">
                  {MANAGER_NAV.find((item) => item.id === activeSection)?.label ?? 'Live Operations'}
                </h1>
                <p className="text-xs text-[var(--text-secondary)]">
                  Operational floor monitoring · System configuration restricted to Administrators
                </p>
              </div>
              <DemoBadge label="DEMONSTRATION MODE" />
            </div>

            <div className="flex items-center gap-2">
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
            {MANAGER_NAV.map((item) => (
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
                  Synchronizing live operations from centralized backend...
                </p>
              </GlassCard>
            )}

            {activeSection === 'operations' && (
              <>
                {/* Daily Operational Summary */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <GlassCard variant="primary" padding="md">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Staff Availability
                    </p>
                    <div className="mt-1.5 text-2xl font-light text-[var(--text-primary)] tabular-nums">
                      {summary?.availableStaff ?? 0} / {summary?.totalStaff ?? 0}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {summary?.busyStaff ?? 0} busy · {summary?.awayStaff ?? 0} away
                    </p>
                  </GlassCard>

                  <GlassCard variant="primary" padding="md">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Active Sessions
                    </p>
                    <div className="mt-1.5 text-2xl font-light text-[var(--accent-start)] tabular-nums">
                      {summary?.activeSessionsCount ?? 0}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      Live duration monitoring
                    </p>
                  </GlassCard>

                  <GlassCard variant="primary" padding="md">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Customers Attended
                    </p>
                    <div className="mt-1.5 text-2xl font-light text-[var(--text-primary)] tabular-nums">
                      {summary?.customersAttendedToday ?? 0}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Completed today</p>
                  </GlassCard>

                  <GlassCard variant="primary" padding="md">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Avg Session Time
                    </p>
                    <div className="mt-1.5 text-2xl font-light text-[var(--text-primary)] tabular-nums">
                      {formatDuration(summary?.averageDurationSeconds ?? 0)}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Daily operational avg</p>
                  </GlassCard>
                </div>

                {/* Live Staff Availability + Live Counter Status */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <GlassCard variant="primary" padding="md">
                    <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)] mb-3">
                      Live Staff Availability
                    </h2>
                    <div className="space-y-2.5">
                      {staffList.map((member) => (
                        <div
                          key={member.id}
                          className="glass-card-secondary flex items-center justify-between rounded-[14px] px-4 py-3"
                        >
                          <div>
                            <div className="text-sm font-medium text-[var(--text-primary)]">
                              {member.name}
                            </div>
                            <div className="text-xs text-[var(--text-secondary)]">
                              {member.counterLabel} · Served today: {member.completedToday}
                            </div>
                          </div>
                          <div className="text-right">
                            <StatusBadge
                              label={availabilityLabel(member.availability)}
                              tone={availabilityTone(member.availability)}
                            />
                            {member.activeSession && (
                              <div className="mt-1 text-xs font-medium text-[var(--text-primary)] tabular-nums">
                                #{member.activeSession.tokenNumber} ·{' '}
                                {formatElapsedSince(member.activeSession.startedAt, nowMs)}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </GlassCard>

                  <GlassCard variant="secondary" padding="md">
                    <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)] mb-3">
                      Live Counter Status
                    </h2>
                    <div className="space-y-2.5">
                      {counterList.map((counter) => (
                        <div
                          key={counter.id}
                          className="glass-card-primary flex items-center justify-between rounded-[14px] px-4 py-3"
                        >
                          <div>
                            <div className="text-sm font-medium text-[var(--text-primary)]">
                              {counter.label}
                            </div>
                            <div className="text-xs text-[var(--text-secondary)]">
                              {counter.assignedStaffName} · {counter.servedToday} completed
                            </div>
                          </div>
                          <StatusBadge
                            label={counter.status}
                            tone={counterTone(counter.status)}
                          />
                        </div>
                      ))}
                    </div>
                  </GlassCard>
                </div>
              </>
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

            {activeSection === 'analytics' && (
              <BusinessIntelligenceView
                token={token}
                filters={sharedFilters}
                onFiltersChange={setSharedFilters}
                onClearFilters={() => setSharedFilters({ datePreset: 'last_30_days' })}
                categories={snapshot?.categories}
                liveSyncNonce={liveSyncNonce}
              />
            )}

            {activeSection === 'sessions' && (
              <GlassCard variant="primary" padding="lg">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-sm font-medium text-[var(--text-primary)]">
                      Active Session Duration Monitoring
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      Independent live session timers across all counters.
                    </p>
                  </div>
                  <StatusBadge
                    label={`${activeSessions.length} Active`}
                    tone={activeSessions.length > 0 ? 'warning' : 'neutral'}
                  />
                </div>

                {activeSessions.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    No customer sessions are currently active.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {activeSessions.map((session) => (
                      <GlassCard key={session.sessionId} variant="secondary" padding="md">
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="text-xs font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                              {session.counterLabel}
                            </div>
                            <div className="mt-0.5 text-base font-medium text-[var(--text-primary)]">
                              Token #{session.tokenNumber}
                            </div>
                            <div className="text-xs text-[var(--text-secondary)]">
                              {session.staffName} · Started {formatTime(session.startedAt)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="inline-flex items-center gap-1.5 text-2xl font-light text-[var(--text-primary)] tabular-nums">
                              <Clock className="h-4 w-4 text-[var(--accent-start)]" strokeWidth={1.75} />
                              {formatElapsedSince(session.startedAt, nowMs)}
                            </div>
                            <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--status-warning)]">
                              Live Timer
                            </div>
                          </div>
                        </div>
                      </GlassCard>
                    ))}
                  </div>
                )}
              </GlassCard>
            )}

            {activeSection === 'performance' && (
              <GlassCard variant="primary" padding="lg">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-sm font-medium text-[var(--text-primary)]">
                      Individual Staff Performance Preview
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      Customer attendance statistics and average session duration by staff member.
                    </p>
                  </div>
                  <DemoBadge label="Daily Operational Summary" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {staffList.map((member) => (
                    <GlassCard key={member.id} variant="secondary" padding="md">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-base font-medium text-[var(--text-primary)]">
                            {member.name}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)]">
                            {member.counterLabel} · {member.staffCode}
                          </div>
                        </div>
                        <StatusBadge
                          label={availabilityLabel(member.availability)}
                          tone={availabilityTone(member.availability)}
                        />
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <div className="rounded-[12px] bg-[var(--bg-card-primary-glass)] px-3 py-2.5">
                          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                            Customers Attended
                          </div>
                          <div className="mt-1 text-xl font-light text-[var(--text-primary)] tabular-nums">
                            {member.completedToday}
                          </div>
                        </div>
                        <div className="rounded-[12px] bg-[var(--bg-card-primary-glass)] px-3 py-2.5">
                          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                            Avg Session Time
                          </div>
                          <div className="mt-1 text-xl font-light text-[var(--text-primary)] tabular-nums">
                            {formatDuration(member.averageDurationSeconds)}
                          </div>
                        </div>
                      </div>
                    </GlassCard>
                  ))}
                </div>
              </GlassCard>
            )}

            {activeSection === 'history' && (
              <GlassCard variant="primary" padding="lg">
                <h2 className="text-sm font-medium text-[var(--text-primary)] mb-3">
                  Operational Activity History
                </h2>
                <div className="space-y-2">
                  {historyList.length === 0 ? (
                    <p className="text-xs text-[var(--text-secondary)]">
                      No operational activity recorded yet.
                    </p>
                  ) : (
                    historyList.map((entry) => (
                      <div
                        key={entry.id}
                        className="glass-card-secondary flex flex-wrap items-center justify-between gap-2 rounded-[14px] px-4 py-2.5"
                      >
                        <div>
                          <div className="text-sm text-[var(--text-primary)]">{entry.message}</div>
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            {entry.actorName} ({entry.actorRole})
                          </div>
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] tabular-nums">
                          {formatTime(entry.timestamp)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </GlassCard>
            )}

            {activeSection === 'settings' && (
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
                  <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    <Lock className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.65} />
                    <span>Restricted Administration</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Administrator account management, security configuration, and demonstration data
                    reset controls are restricted to the Administrator role and enforced on the
                    centralized backend.
                  </p>
                </GlassCard>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
