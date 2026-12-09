import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  CheckCircle2,
  Clock,
  Home,
  Pause,
  Play,
  RefreshCw,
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
  StatusBadge,
  ThemeSelector,
  type BottomNavItem,
} from '@oddform/ui';
import type {
  DemoAvailabilityState,
  DesktopWindowAction,
  DesktopWindowState,
  HealthResponse,
} from '@oddform/types';
import {
  DEMO_ACTIVITY_PREVIEW,
  DEMO_NOTIFICATIONS_PREVIEW,
  DEMO_QUEUE_PREVIEW,
  DEMO_STAFF_PROFILE,
} from './demoData';
import { TitleBar } from './components/TitleBar';

type NavTab = 'home' | 'queue' | 'activity' | 'notifications' | 'settings';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:4000';

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [windowState, setWindowState] = useState<DesktopWindowState | null>(null);

  // Demonstration staff state (preserved across theme switches)
  const [availability, setAvailability] = useState<DemoAvailabilityState>(
    DEMO_STAFF_PROFILE.availability,
  );
  const [sessionActive, setSessionActive] = useState<boolean>(true);
  const [sessionPaused, setSessionPaused] = useState<boolean>(false);
  const [sessionSeconds, setSessionSeconds] = useState<number>(DEMO_STAFF_PROFILE.sessionSeconds);
  const [dailyCount, setDailyCount] = useState<number>(DEMO_STAFF_PROFILE.dailyCount);
  const [tokenNumber, setTokenNumber] = useState<number>(108);
  const [quickNote, setQuickNote] = useState<string>('');

  // Live backend health check
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState<boolean>(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  const fetchHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/health`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as HealthResponse;
      setHealth(data);
    } catch {
      setHealth(null);
      setHealthError('Central API offline');
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth();
  }, [fetchHealth]);

  // Subscribe to Electron window state
  useEffect(() => {
    const bridge = window.oddformDesktop;
    if (!bridge) return;

    void bridge.window.getState().then(setWindowState);
    return bridge.window.onStateChange(setWindowState);
  }, []);

  // Live demo session timer (does NOT reset on theme changes)
  useEffect(() => {
    if (!sessionActive || sessionPaused) return;
    const timer = window.setInterval(() => {
      setSessionSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionActive, sessionPaused]);

  const handleWindowControl = useCallback((action: DesktopWindowAction) => {
    const bridge = window.oddformDesktop;
    if (bridge) {
      void bridge.window.control(action);
    }
  }, []);

  const handleCompleteAndNext = () => {
    setDailyCount((prev) => prev + 1);
    setTokenNumber((prev) => prev + 1);
    setSessionSeconds(0);
    setSessionActive(true);
    setSessionPaused(false);
    setAvailability('serving');
  };

  const navItems: BottomNavItem[] = useMemo(
    () => [
      { id: 'home', label: 'Home', icon: <Home className="h-4 w-4" strokeWidth={1.65} /> },
      { id: 'queue', label: 'Queue', icon: <Users className="h-4 w-4" strokeWidth={1.65} /> },
      {
        id: 'activity',
        label: 'History',
        icon: <Activity className="h-4 w-4" strokeWidth={1.65} />,
      },
      {
        id: 'notifications',
        label: 'Alerts',
        icon: <Bell className="h-4 w-4" strokeWidth={1.65} />,
        badgeCount: DEMO_NOTIFICATIONS_PREVIEW.filter((n) => n.unread).length,
      },
      {
        id: 'settings',
        label: 'Settings',
        icon: <Settings className="h-4 w-4" strokeWidth={1.65} />,
      },
    ],
    [],
  );

  const availabilityTone =
    availability === 'available'
      ? 'positive'
      : availability === 'serving'
        ? 'warning'
        : 'neutral';

  const availabilityLabel =
    availability === 'available'
      ? 'Available'
      : availability === 'serving'
        ? 'Serving'
        : 'Away';

  return (
    <div className="h-full w-full p-1.5 select-none">
      <div className="glass-surface flex h-full w-full flex-col overflow-hidden rounded-[24px]">
        <TitleBar windowState={windowState} onControl={handleWindowControl} />

        <main className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3">
          {/* Top identity + demo indicator */}
          <div className="flex items-center justify-between gap-2">
            <DemoBadge label="Phase 1 Demo Preview" />
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
              {health ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-[var(--status-positive)]" strokeWidth={1.75} />
                  <span>API Ready</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} />
                  <span>{healthError ?? 'Checking API'}</span>
                </>
              )}
            </div>
          </div>

          {activeTab === 'home' && (
            <>
              {/* Staff & Counter Identification Card */}
              <GlassCard variant="primary" padding="md">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      {DEMO_STAFF_PROFILE.counterLabel} · {DEMO_STAFF_PROFILE.staffCode}
                    </p>
                    <h1 className="mt-0.5 text-lg font-light tracking-[0.01em] text-[var(--text-primary)]">
                      {DEMO_STAFF_PROFILE.staffName}
                    </h1>
                  </div>
                  <StatusBadge label={availabilityLabel} tone={availabilityTone} />
                </div>

                {/* Quick availability switcher */}
                <div className="mt-3 grid grid-cols-3 gap-1.5">
                  {(['available', 'serving', 'away'] as const).map((state) => (
                    <button
                      key={state}
                      type="button"
                      onClick={() => setAvailability(state)}
                      className={`h-7 rounded-full text-[11px] font-medium capitalize border transition-all duration-150 cursor-pointer ${
                        availability === state
                          ? 'border-[var(--accent-start)] bg-[var(--bg-card-primary)] text-[var(--text-primary)]'
                          : 'border-[var(--border-glass-subtle)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {state}
                    </button>
                  ))}
                </div>
              </GlassCard>

              {/* Active Customer Session Card */}
              <GlassCard variant="primary" padding="md">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    Active Session
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] tabular-nums">
                    <Clock className="h-3.5 w-3.5" strokeWidth={1.65} />
                    {sessionPaused ? 'Paused' : 'Live'}
                  </span>
                </div>

                <div className="mt-2 flex items-baseline justify-between">
                  <div>
                    <div className="text-2xl font-light tracking-[0.02em] text-[var(--text-primary)] tabular-nums">
                      Token #A-{tokenNumber}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Counter service preview
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-light tracking-[0.04em] text-[var(--text-primary)] tabular-nums">
                      {formatTimer(sessionSeconds)}
                    </div>
                    <p className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                      Duration
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <Button
                    variant="primary"
                    size="md"
                    className="flex-1"
                    onClick={handleCompleteAndNext}
                    leftIcon={<CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />}
                  >
                    Next Customer
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setSessionPaused((prev) => !prev)}
                    leftIcon={
                      sessionPaused ? (
                        <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                      ) : (
                        <Pause className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )
                    }
                  >
                    {sessionPaused ? 'Resume' : 'Pause'}
                  </Button>
                </div>
              </GlassCard>

              {/* Compact Frosted-Glass Stat Cards */}
              <div className="grid grid-cols-2 gap-2.5">
                <GlassCard variant="secondary" padding="sm">
                  <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    Served Today
                  </p>
                  <div className="mt-1 text-xl font-light text-[var(--text-primary)] tabular-nums">
                    {dailyCount}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">Demo counter total</p>
                </GlassCard>

                <GlassCard variant="secondary" padding="sm">
                  <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    Avg Session
                  </p>
                  <div className="mt-1 text-xl font-light text-[var(--text-primary)] tabular-nums">
                    {DEMO_STAFF_PROFILE.averageDurationLabel}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">Minutes : Seconds</p>
                </GlassCard>
              </div>
            </>
          )}

          {activeTab === 'queue' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  Waiting Queue Preview
                </h2>
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {DEMO_QUEUE_PREVIEW.length} waiting
                </span>
              </div>

              <Input
                label="Quick Session Note (Preserved Across Theme Switch)"
                placeholder="Type a note to test state persistence..."
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
              />

              {DEMO_QUEUE_PREVIEW.map((item) => (
                <GlassCard key={item.id} variant="primary" padding="sm" interactive>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)] tabular-nums">
                        Token #{item.token}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">{item.category}</div>
                    </div>
                    <StatusBadge label={`Wait ${item.waitLabel}`} tone="neutral" dot={false} />
                  </div>
                </GlassCard>
              ))}
            </div>
          )}

          {activeTab === 'activity' && (
            <div className="space-y-2.5">
              <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                Recent Activity Preview
              </h2>
              {DEMO_ACTIVITY_PREVIEW.map((entry) => (
                <GlassCard key={entry.id} variant="secondary" padding="sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)]">
                        {entry.label}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {entry.counter} · {entry.timestamp}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-medium text-[var(--text-primary)] tabular-nums">
                        {entry.duration}
                      </div>
                      <div className="text-[10px] capitalize text-[var(--status-positive)]">
                        {entry.status}
                      </div>
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-2.5">
              <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                Notifications
              </h2>
              {DEMO_NOTIFICATIONS_PREVIEW.map((note) => (
                <GlassCard key={note.id} variant="primary" padding="sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-medium text-[var(--text-primary)]">
                      {note.title}
                    </div>
                    <span className="text-[10px] text-[var(--text-secondary)] shrink-0">
                      {note.timestamp}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {note.detail}
                  </p>
                </GlassCard>
              ))}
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
                <div className="flex items-center justify-between">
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
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Centralized API
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {health
                        ? `Connected · DB: ${health.database.status}`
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
            </div>
          )}
        </main>

        <footer className="px-3.5 pb-3 pt-1">
          <BottomNav
            items={navItems}
            activeId={activeTab}
            onSelect={(id) => setActiveTab(id as NavTab)}
          />
        </footer>
      </div>
    </div>
  );
};
