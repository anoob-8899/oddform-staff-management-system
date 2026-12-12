import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  Database,
  Download,
  FileSpreadsheet,
  History,
  LayoutGrid,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Server,
  Settings,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  BottomNav,
  Button,
  DemoBadge,
  GlassCard,
  Input,
  ModalDialog,
  StatusBadge,
  ThemeSelector,
  ThemeToggle,
  type BottomNavItem,
} from '@oddform/ui';
import type {
  AnalyticsDashboardResponse,
  DemoAdminSystemInfo,
  DemoUser,
  DemoWorkspaceSnapshot,
  ExcelExportType,
} from '@oddform/types';
import { mobileApi } from '../api';
import {
  availabilityLabel,
  availabilityTone,
  counterTone,
  formatDuration,
  formatElapsedSince,
  formatTimeIST,
} from '../utils/format';

export type OpsMobileTab = 'overview' | 'roster' | 'history' | 'settings';

export interface MobileOpsWorkspaceProps {
  user: DemoUser;
  token: string;
  snapshot: DemoWorkspaceSnapshot | null;
  socketConnected: boolean;
  isOnline: boolean;
  serverUrl: string;
  activeTab: OpsMobileTab;
  onTabChange: (tab: OpsMobileTab) => void;
  resetModalOpen: boolean;
  onSetResetModalOpen: (open: boolean) => void;
  onRefresh: () => Promise<void>;
  onResetComplete: (snapshot: DemoWorkspaceSnapshot) => void;
  onUpdateServerUrl: (url: string) => Promise<void>;
  onLogout: () => Promise<void>;
}

export const MobileOpsWorkspace: React.FC<MobileOpsWorkspaceProps> = ({
  user,
  token,
  snapshot,
  socketConnected,
  isOnline,
  serverUrl,
  activeTab,
  onTabChange,
  resetModalOpen,
  onSetResetModalOpen,
  onRefresh,
  onResetComplete,
  onUpdateServerUrl,
  onLogout,
}) => {
  const isAdmin = user.role === 'ADMIN';
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [systemInfo, setSystemInfo] = useState<DemoAdminSystemInfo | null>(null);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [serverDraft, setServerDraft] = useState(serverUrl);
  const [serverFeedback, setServerFeedback] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsDashboardResponse | null>(null);
  const [exportingType, setExportingType] = useState<ExcelExportType | null>(null);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  useEffect(() => {
    void mobileApi
      .getAnalytics(token, 'last_30_days')
      .then(setAnalytics)
      .catch(() => {});
  }, [token, snapshot?.summary.customersAttendedToday, snapshot?.resetCount]);

  const handleMobileExcelExport = async (type: ExcelExportType) => {
    setExportingType(type);
    setExportFeedback(null);
    try {
      const res = await mobileApi.downloadExcelReport(token, type);
      setExportFeedback(
        res.sharedNative
          ? `Opened native share/save for ${res.filename}`
          : `Downloaded ${res.filename}`,
      );
    } catch (err) {
      setExportFeedback(err instanceof Error ? err.message : 'Excel export failed.');
    } finally {
      setExportingType(null);
    }
  };

  useEffect(() => {
    setServerDraft(serverUrl);
  }, [serverUrl]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadSystemInfo = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const info = await mobileApi.getAdminSystemInfo(token);
      setSystemInfo(info);
    } catch {
      // Handled gracefully
    }
  }, [isAdmin, token]);

  useEffect(() => {
    void loadSystemInfo();
  }, [loadSystemInfo, snapshot?.resetCount]);

  const handleSync = async () => {
    setRefreshing(true);
    setSyncError(null);
    try {
      await Promise.all([onRefresh(), loadSystemInfo()]);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to sync with backend.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    setResetError(null);
    try {
      const updated = await mobileApi.resetDemoData(token);
      onResetComplete(updated);
      onSetResetModalOpen(false);
      await loadSystemInfo();
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Failed to reset demonstration data.');
    } finally {
      setResetting(false);
    }
  };

  const handleSaveServer = async () => {
    setServerFeedback(null);
    try {
      await onUpdateServerUrl(serverDraft);
      setServerFeedback('Backend server updated and verified.');
    } catch (err) {
      setServerFeedback(err instanceof Error ? err.message : 'Unable to update server URL.');
    }
  };

  const navItems: BottomNavItem[] = useMemo(
    () => [
      { id: 'overview', label: 'Overview', icon: <LayoutGrid className="h-4 w-4" strokeWidth={1.65} /> },
      { id: 'roster', label: 'Staff', icon: <Users className="h-4 w-4" strokeWidth={1.65} /> },
      { id: 'history', label: 'History', icon: <History className="h-4 w-4" strokeWidth={1.65} /> },
      { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" strokeWidth={1.65} /> },
    ],
    [],
  );

  const summary = snapshot?.summary;
  const staffList = snapshot?.staff ?? [];
  const counterList = snapshot?.counters ?? [];
  const activeSessions = snapshot?.activeSessions ?? [];
  const historyList = snapshot?.history ?? [];

  return (
    <div className="flex h-full min-h-screen w-full flex-col bg-[var(--bg-outer)] text-[var(--text-primary)]">
      <header className="safe-top flex items-center justify-between gap-2 border-b border-[var(--border-divider)] bg-[var(--bg-surface-glass)] px-4 pb-3 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium text-white shrink-0"
            style={{ background: 'var(--accent-gradient)' }}
            aria-hidden="true"
          >
            OF
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--text-primary)] truncate">
              ODDFORM
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] truncate">
              {isAdmin ? 'Administrator Portal' : 'Manager Portal'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleSync()}
            disabled={refreshing}
            aria-label="Sync now"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          <ThemeToggle />
          <button
            type="button"
            onClick={() => void onLogout()}
            aria-label="Logout"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <DemoBadge label="DEMONSTRATION MODE" />
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            {!isOnline ? (
              <>
                <WifiOff className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                <span className="text-[var(--status-danger)]">Offline</span>
              </>
            ) : socketConnected ? (
              <>
                <Wifi className="h-3.5 w-3.5 text-[var(--status-positive)]" />
                <span>Live Sync</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-[var(--status-warning)]" />
                <span>Reconnecting...</span>
              </>
            )}
          </div>
        </div>

        {syncError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-[14px] border border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--status-danger)]"
          >
            <span>{syncError}</span>
            <button type="button" onClick={() => setSyncError(null)} className="underline shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {!snapshot && activeTab !== 'settings' && (
          <GlassCard variant="secondary" padding="md">
            <p className="text-xs text-[var(--text-secondary)]">
              Synchronizing live operations from centralized backend...
            </p>
          </GlassCard>
        )}

        {activeTab === 'overview' && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <GlassCard variant="primary" padding="sm">
                <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Available / Total
                </p>
                <div className="mt-1 text-2xl font-light text-[var(--status-positive)] tabular-nums">
                  {summary?.availableStaff ?? 0} / {summary?.totalStaff ?? 0}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {summary?.busyStaff ?? 0} busy · {summary?.awayStaff ?? 0} away
                </p>
              </GlassCard>

              <GlassCard variant="primary" padding="sm">
                <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Active Sessions
                </p>
                <div className="mt-1 text-2xl font-light text-[var(--accent-start)] tabular-nums">
                  {summary?.activeSessionsCount ?? 0}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {summary?.activeCounters ?? 0} active counters
                </p>
              </GlassCard>

              <GlassCard variant="primary" padding="sm">
                <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Attended Today
                </p>
                <div className="mt-1 text-2xl font-light text-[var(--text-primary)] tabular-nums">
                  {summary?.customersAttendedToday ?? 0}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">Completed today</p>
              </GlassCard>

              <GlassCard variant="primary" padding="sm">
                <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Avg Session
                </p>
                <div className="mt-1 text-2xl font-light text-[var(--text-primary)] tabular-nums">
                  {formatDuration(summary?.averageDurationSeconds ?? 0)}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">MM:SS average</p>
              </GlassCard>
            </div>

            {/* 30-Day Dynamic BI & Native Android Excel Export Card */}
            <GlassCard variant="primary" padding="md" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--accent-start)]" />
                  <span>30-Day BI &amp; Excel Reports</span>
                </div>
                <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                  {analytics?.totalMatchingRecords ?? 0} visits
                </span>
              </div>
              {analytics && (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] p-2">
                    <div className="text-[10px] text-[var(--text-secondary)]">Revenue</div>
                    <div className="text-xs font-medium tabular-nums text-[var(--text-primary)]">
                      ₹{analytics.businessAnalytics.totalRecordedSalesRevenue.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] p-2">
                    <div className="text-[10px] text-[var(--text-secondary)]">Conversion</div>
                    <div className="text-xs font-medium tabular-nums text-[var(--status-positive)]">
                      {analytics.businessAnalytics.salesConversionRate !== null
                        ? `${analytics.businessAnalytics.salesConversionRate}%`
                        : 'N/A'}
                    </div>
                  </div>
                  <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] p-2">
                    <div className="text-[10px] text-[var(--text-secondary)]">Waiting</div>
                    <div className="text-xs font-medium tabular-nums text-orange-600 dark:text-orange-400">
                      {snapshot?.waitingQueue.length ?? 0} now
                    </div>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  loading={exportingType === 'complete'}
                  disabled={exportingType !== null || !isOnline}
                  onClick={() => void handleMobileExcelExport('complete')}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                >
                  Download Excel
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={exportingType === 'today'}
                  disabled={exportingType !== null || !isOnline}
                  onClick={() => void handleMobileExcelExport('today')}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                >
                  Today&apos;s Excel
                </Button>
              </div>
              {exportFeedback && (
                <p className="text-[11px] text-[var(--text-secondary)]">{exportFeedback}</p>
              )}
            </GlassCard>

            <GlassCard variant="primary" padding="md">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <Activity className="h-3.5 w-3.5 text-[var(--accent-start)]" />
                  <span>Active Sessions</span>
                </div>
                <StatusBadge
                  label={activeSessions.length > 0 ? `${activeSessions.length} Live` : 'Idle'}
                  tone={activeSessions.length > 0 ? 'warning' : 'neutral'}
                />
              </div>

              {activeSessions.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  No active customer sessions right now.
                </p>
              ) : (
                <div className="space-y-2">
                  {activeSessions.map((session) => (
                    <div
                      key={session.sessionId}
                      className="glass-card-secondary flex items-center justify-between rounded-[14px] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {session.counterLabel} · #{session.tokenNumber}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] truncate">
                          {session.staffName} · {formatTimeIST(session.startedAt)}
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1 text-base font-light text-[var(--text-primary)] tabular-nums shrink-0">
                        <Clock className="h-3.5 w-3.5 text-[var(--accent-start)]" />
                        {formatElapsedSince(session.startedAt, nowMs)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>

            <GlassCard variant="secondary" padding="md">
              <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)] mb-2.5">
                Live Counter Status
              </h2>
              <div className="space-y-2">
                {counterList.map((counter) => (
                  <div
                    key={counter.id}
                    className="glass-card-primary flex items-center justify-between rounded-[14px] px-3.5 py-2.5"
                  >
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)]">
                        {counter.label}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {counter.assignedStaffName} · {counter.servedToday} served
                      </div>
                    </div>
                    <StatusBadge label={counter.status} tone={counterTone(counter.status)} />
                  </div>
                ))}
              </div>
            </GlassCard>
          </>
        )}

        {activeTab === 'roster' && (
          <div className="space-y-3">
            {staffList.map((member) => (
              <GlassCard key={member.id} variant="primary" padding="md">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-base font-medium text-[var(--text-primary)] truncate">
                      {member.name}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate">
                      {member.counterLabel} · {member.staffCode}
                    </div>
                  </div>
                  <StatusBadge
                    label={availabilityLabel(member.availability)}
                    tone={availabilityTone(member.availability)}
                  />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] px-2.5 py-2">
                    <div className="text-[10px] uppercase text-[var(--text-secondary)]">Served</div>
                    <div className="mt-0.5 font-medium tabular-nums">{member.completedToday}</div>
                  </div>
                  <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] px-2.5 py-2">
                    <div className="text-[10px] uppercase text-[var(--text-secondary)]">Avg</div>
                    <div className="mt-0.5 font-medium tabular-nums">
                      {formatDuration(member.averageDurationSeconds)}
                    </div>
                  </div>
                  <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] px-2.5 py-2">
                    <div className="text-[10px] uppercase text-[var(--text-secondary)]">Active</div>
                    <div className="mt-0.5 font-medium tabular-nums truncate">
                      {member.activeSession ? `#${member.activeSession.tokenNumber}` : 'None'}
                    </div>
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-2">
            {historyList.length === 0 ? (
              <GlassCard variant="secondary" padding="md">
                <p className="text-xs text-[var(--text-secondary)]">No activity events yet.</p>
              </GlassCard>
            ) : (
              historyList.map((entry) => (
                <GlassCard key={entry.id} variant="secondary" padding="sm">
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    {entry.message}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>
                      {entry.actorName} ({entry.actorRole})
                    </span>
                    <span className="tabular-nums">{formatTimeIST(entry.timestamp)} IST</span>
                  </div>
                </GlassCard>
              ))
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-3">
            <GlassCard variant="primary" padding="md">
              <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                Appearance
              </h2>
              <p className="mt-1 mb-3 text-xs text-[var(--text-secondary)]">
                Light, Dark, or System Default.
              </p>
              <ThemeSelector />
            </GlassCard>

            <GlassCard variant="secondary" padding="md">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                <Server className="h-3.5 w-3.5 text-[var(--accent-start)]" />
                <span>Backend Server</span>
              </div>
              <div className="mt-2.5 space-y-2">
                <Input
                  value={serverDraft}
                  onChange={(e) => setServerDraft(e.target.value)}
                  placeholder="https://oddform-server.onrender.com"
                />
                {serverFeedback && (
                  <p className="text-xs text-[var(--text-secondary)]">{serverFeedback}</p>
                )}
                <Button variant="secondary" size="sm" onClick={() => void handleSaveServer()}>
                  Save & Reconnect
                </Button>
              </div>
            </GlassCard>

            {isAdmin ? (
              <GlassCard variant="secondary" padding="md">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-[var(--accent-start)]" />
                    <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Demo Data Store
                    </h2>
                  </div>
                  <DemoBadge label="Admin Only" />
                </div>
                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  Active sessions: {systemInfo?.activeAuthSessions ?? 0} · Sockets:{' '}
                  {systemInfo?.connectedSockets ?? 0} · Resets:{' '}
                  {systemInfo?.resetCount ?? snapshot?.resetCount ?? 0}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    setResetError(null);
                    onSetResetModalOpen(true);
                  }}
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                >
                  Reset Demo Data
                </Button>
              </GlassCard>
            ) : (
              <GlassCard variant="secondary" padding="md">
                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Restricted Administration</span>
                </div>
                <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                  System configuration and demo reset controls are restricted to Administrators.
                </p>
              </GlassCard>
            )}

            <Button
              variant="secondary"
              size="md"
              className="w-full"
              onClick={() => void onLogout()}
              leftIcon={<LogOut className="h-4 w-4" />}
            >
              Logout ({user.name})
            </Button>
          </div>
        )}
      </main>

      <footer className="safe-bottom px-4 pt-1.5">
        <BottomNav
          items={navItems}
          activeId={activeTab}
          onSelect={(id) => onTabChange(id as OpsMobileTab)}
        />
      </footer>

      <ModalDialog
        open={resetModalOpen}
        onClose={() => !resetting && onSetResetModalOpen(false)}
        title="Reset Demonstration Data"
        subtitle="Administrator-only action"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={resetting}
              onClick={() => onSetResetModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={resetting}
              onClick={() => void handleConfirmReset()}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Confirm Reset
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-[var(--text-secondary)]">
          <div className="flex items-start gap-2 rounded-[14px] border border-[var(--status-warning)] bg-[var(--status-warning-bg)] p-3 text-[var(--status-warning)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Clears active customer sessions, restores staff to Available, and resets counters to
              their initial demonstration values across all connected devices.
            </span>
          </div>
          {resetError && <p className="text-[var(--status-danger)]">{resetError}</p>}
        </div>
      </ModalDialog>
    </div>
  );
};
