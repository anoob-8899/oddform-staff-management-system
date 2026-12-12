import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Home,
  LogOut,
  PlayCircle,
  RefreshCw,
  Server,
  Settings,
  UserPlus,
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
import type { DemoStaffPersonalSnapshot, DemoUser } from '@oddform/types';
import { mobileApi, type MobileCompletePayload } from '../api';
import {
  availabilityLabel,
  availabilityTone,
  formatDuration,
  formatElapsedSince,
  formatTimeIST,
} from '../utils/format';

export type StaffMobileTab = 'home' | 'activity' | 'settings';

export interface MobileStaffWorkspaceProps {
  user: DemoUser;
  token: string;
  snapshot: DemoStaffPersonalSnapshot | null;
  socketConnected: boolean;
  isOnline: boolean;
  serverUrl: string;
  activeTab: StaffMobileTab;
  onTabChange: (tab: StaffMobileTab) => void;
  actionLoading: boolean;
  actionError: string | null;
  lastCompletedNote: string | null;
  logoutConfirmOpen: boolean;
  onSetLogoutConfirmOpen: (open: boolean) => void;
  onRegisterArrival: () => Promise<void>;
  onAttendCustomer: (visitId?: string) => Promise<void>;
  onUpdatePurpose: (purpose: string) => Promise<void>;
  onCompleteSession: (payload?: MobileCompletePayload) => Promise<void>;
  onStatusChange: (status: 'AVAILABLE' | 'AWAY') => Promise<void>;
  onRefresh: () => Promise<void>;
  onUpdateServerUrl: (url: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onConfirmLogout: () => Promise<void>;
}

export const MobileStaffWorkspace: React.FC<MobileStaffWorkspaceProps> = ({
  user,
  token,
  snapshot,
  socketConnected,
  isOnline,
  serverUrl,
  activeTab,
  onTabChange,
  actionLoading,
  actionError,
  lastCompletedNote,
  logoutConfirmOpen,
  onSetLogoutConfirmOpen,
  onRegisterArrival,
  onAttendCustomer,
  onUpdatePurpose,
  onCompleteSession,
  onStatusChange,
  onRefresh,
  onUpdateServerUrl,
  onLogout,
  onConfirmLogout,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [serverDraft, setServerDraft] = useState(serverUrl);
  const [serverFeedback, setServerFeedback] = useState<string | null>(null);
  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [outcome, setOutcome] = useState('Purchased');
  const [purchaseAmount, setPurchaseAmount] = useState('');
  const [followUpRequired, setFollowUpRequired] = useState(false);
  const [followUpDate, setFollowUpDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  useEffect(() => {
    setServerDraft(serverUrl);
  }, [serverUrl]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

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

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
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

  return (
    <div className="flex h-full min-h-screen w-full flex-col bg-[var(--bg-outer)] text-[var(--text-primary)]">
      {/* Mobile Header */}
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
              {staff?.counterLabel ?? user.assignedCounterLabel ?? 'Staff Counter'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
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

      <main className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3">
        {/* Connectivity + Demo Status Strip */}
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
                <span>Synced</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-[var(--status-warning)]" />
                <span>Reconnecting...</span>
              </>
            )}
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[14px] border border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-3 py-2.5 text-xs text-[var(--status-danger)]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {activeTab === 'home' && (
          <>
            <GlassCard variant="primary" padding="md">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    {staff?.counterLabel ?? user.assignedCounterLabel ?? 'Counter'} ·{' '}
                    {staff?.staffCode ?? user.staffCode ?? 'STAFF'}
                  </p>
                  <h1 className="mt-0.5 text-lg font-light text-[var(--text-primary)] truncate">
                    {staff?.name ?? user.name}
                  </h1>
                </div>
                <StatusBadge
                  label={availabilityLabel(staff?.availability ?? 'AVAILABLE')}
                  tone={availabilityTone(staff?.availability ?? 'AVAILABLE')}
                />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={actionLoading || Boolean(activeSession) || staff?.availability === 'AVAILABLE'}
                  onClick={() => void onStatusChange('AVAILABLE')}
                  className={`h-9 rounded-full text-xs font-medium border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    staff?.availability === 'AVAILABLE'
                      ? 'border-[var(--accent-start)] bg-[var(--bg-card-primary)] text-[var(--text-primary)]'
                      : 'border-[var(--border-glass-subtle)] bg-transparent text-[var(--text-secondary)]'
                  }`}
                >
                  Available
                </button>
                <button
                  type="button"
                  disabled={actionLoading || Boolean(activeSession) || staff?.availability === 'AWAY'}
                  onClick={() => void onStatusChange('AWAY')}
                  className={`h-9 rounded-full text-xs font-medium border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    staff?.availability === 'AWAY'
                      ? 'border-[var(--accent-start)] bg-[var(--bg-card-primary)] text-[var(--text-primary)]'
                      : 'border-[var(--border-glass-subtle)] bg-transparent text-[var(--text-secondary)]'
                  }`}
                >
                  Away
                </button>
              </div>
            </GlassCard>

            <GlassCard variant="primary" padding="md">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  {activeSession ? 'Active Customer Session' : 'Customer Session'}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                  <Clock className="h-3.5 w-3.5" />
                  {activeSession ? 'Live Timer' : 'Standby'}
                </span>
              </div>

              {activeSession ? (
                <>
                  <div className="mt-3 flex items-baseline justify-between">
                    <div>
                      <div className="text-xl font-light text-[var(--text-primary)] tabular-nums">
                        Token #{activeSession.tokenNumber}
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Started {formatTimeIST(activeSession.startedAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-light text-[var(--text-primary)] tabular-nums">
                        {formatElapsedSince(activeSession.startedAt, nowMs)}
                      </div>
                      <p className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                        Elapsed
                      </p>
                    </div>
                  </div>
                  <div className="mt-3">
                    <label className="block text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)] mb-1">
                      Visit Purpose
                    </label>
                    <select
                      value={activeSession.visitPurpose}
                      onChange={(e) => void onUpdatePurpose(e.target.value)}
                      className="w-full h-9 rounded-[12px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)]"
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
                    size="lg"
                    className="mt-3 w-full"
                    loading={actionLoading}
                    onClick={() => {
                      setOutcome('Purchased');
                      setPurchaseAmount('');
                      setFollowUpRequired(false);
                      setFollowUpDate('');
                      setRemarks('');
                      setCompleteModalOpen(true);
                    }}
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  >
                    Complete Customer Session
                  </Button>
                </>
              ) : (
                <>
                  <div className="mt-2.5">
                    <div className="text-base font-light text-[var(--text-primary)]">
                      {staff?.availability === 'AWAY'
                        ? 'Counter paused while Away'
                        : 'Ready to attend next customer'}
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {lastCompletedNote ??
                        'Select a waiting customer or start a synchronized counter session.'}
                    </p>
                  </div>
                  {(snapshot?.waitingQueue.length ?? 0) > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {snapshot?.waitingQueue.slice(0, 3).map((w) => (
                        <div
                          key={w.visitId}
                          className="flex items-center justify-between gap-2 rounded-[12px] bg-[var(--bg-card-secondary-glass)] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-medium">#{w.tokenNumber}</span> · {w.visitPurpose}{' '}
                            ({formatElapsedSince(w.arrivalTime, nowMs)})
                          </div>
                          <button
                            type="button"
                            disabled={actionLoading || staff?.availability === 'AWAY' || !isOnline}
                            onClick={() => void onAttendCustomer(w.visitId)}
                            className="rounded-full btn-primary-pill px-3 py-1 text-[11px] font-medium shrink-0"
                          >
                            Attend
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-3.5 flex items-center gap-2">
                    <Button
                      variant="primary"
                      size="lg"
                      className="flex-1"
                      loading={actionLoading}
                      disabled={staff?.availability === 'AWAY' || !isOnline}
                      onClick={() => void onAttendCustomer()}
                      leftIcon={<PlayCircle className="h-4 w-4" />}
                    >
                      Start Attending
                    </Button>
                    <Button
                      variant="secondary"
                      size="lg"
                      loading={actionLoading}
                      disabled={!isOnline}
                      onClick={() => void onRegisterArrival()}
                      leftIcon={<UserPlus className="h-4 w-4" />}
                    >
                      Arrival
                    </Button>
                  </div>
                </>
              )}
            </GlassCard>

            <div className="grid grid-cols-2 gap-3">
              <GlassCard variant="secondary" padding="md">
                <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Served Today
                </p>
                <div className="mt-1 text-2xl font-light text-[var(--text-primary)] tabular-nums">
                  {staff?.completedToday ?? 0}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {staff?.counterLabel ?? 'Counter'} total
                </p>
              </GlassCard>

              <GlassCard variant="secondary" padding="md">
                <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  My Excel Export
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-2 w-full"
                  loading={exporting}
                  onClick={async () => {
                    setExporting(true);
                    setExportMsg(null);
                    try {
                      const res = await mobileApi.downloadExcelReport(token, 'staff');
                      setExportMsg(`Ready: ${res.filename}`);
                    } catch (err) {
                      setExportMsg(err instanceof Error ? err.message : 'Export failed');
                    } finally {
                      setExporting(false);
                    }
                  }}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                >
                  Download Excel
                </Button>
                {exportMsg && (
                  <p className="mt-1 text-[10px] text-[var(--text-secondary)] truncate">{exportMsg}</p>
                )}
              </GlassCard>
            </div>

            <ModalDialog
              open={completeModalOpen}
              onClose={() => setCompleteModalOpen(false)}
              title="Complete Customer Session"
              subtitle={
                activeSession ? `Token #${activeSession.tokenNumber} · ${activeSession.visitPurpose}` : undefined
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
                    onClick={async () => {
                      const parsedAmt =
                        outcome === 'Purchased' && purchaseAmount.trim() !== ''
                          ? Number(purchaseAmount)
                          : null;
                      await onCompleteSession({
                        visitPurpose: activeSession?.visitPurpose,
                        serviceOutcome: outcome,
                        purchaseAmount:
                          parsedAmt !== null && Number.isFinite(parsedAmt) ? parsedAmt : null,
                        followUpRequired: followUpRequired || outcome === 'Follow-up Required',
                        followUpDate:
                          (followUpRequired || outcome === 'Follow-up Required') && followUpDate
                            ? followUpDate
                            : null,
                        remarks: remarks.trim() || undefined,
                      });
                      setCompleteModalOpen(false);
                    }}
                  >
                    Confirm
                  </Button>
                </>
              }
            >
              <div className="space-y-2.5 text-xs">
                <select
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                  className="w-full h-9 rounded-[10px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)]"
                >
                  {(snapshot?.categories.serviceOutcomes ?? ['Purchased', 'Enquiry Only', 'Service Completed']).map(
                    (o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ),
                  )}
                </select>
                {outcome === 'Purchased' && (
                  <input
                    type="number"
                    min={0}
                    placeholder="Purchase Amount (₹ INR)"
                    value={purchaseAmount}
                    onChange={(e) => setPurchaseAmount(e.target.value)}
                    className="w-full h-9 rounded-[10px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)]"
                  />
                )}
                <label className="flex items-center gap-2 text-xs">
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
                    className="w-full h-9 rounded-[10px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)]"
                  />
                )}
                <input
                  type="text"
                  placeholder="Remarks (Optional)"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full h-9 rounded-[10px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)]"
                />
              </div>
            </ModalDialog>
          </>
        )}

        {activeTab === 'activity' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                My Activity History
              </h2>
              <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                {snapshot?.history.length ?? 0} events
              </span>
            </div>
            {(snapshot?.history ?? []).length === 0 ? (
              <GlassCard variant="secondary" padding="md">
                <p className="text-xs text-[var(--text-secondary)]">No activity recorded yet.</p>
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
                        {formatTimeIST(entry.timestamp)} IST
                      </div>
                    </div>
                    {entry.durationSeconds !== undefined && (
                      <span className="text-xs font-medium text-[var(--status-positive)] tabular-nums shrink-0">
                        {formatDuration(entry.durationSeconds)}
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
              <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                Appearance
              </h2>
              <p className="mt-1 mb-3 text-xs text-[var(--text-secondary)]">
                Switches instantly without interrupting active sessions or timers.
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
          onSelect={(id) => onTabChange(id as StaffMobileTab)}
        />
      </footer>

      <ModalDialog
        open={logoutConfirmOpen}
        onClose={() => onSetLogoutConfirmOpen(false)}
        title="Active Session In Progress"
        subtitle={activeSession ? `Token #${activeSession.tokenNumber} is still active` : undefined}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => onSetLogoutConfirmOpen(false)}>
              Stay Signed In
            </Button>
            <Button variant="primary" size="sm" onClick={() => void onConfirmLogout()}>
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
