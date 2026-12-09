import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Database,
  LayoutGrid,
  MonitorSmartphone,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Users,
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
import type { HealthResponse } from '@oddform/types';
import { DEMO_ADMIN_METRICS, DEMO_COUNTERS, DEMO_STAFF_ROSTER } from './demoData';

type AdminSection = 'overview' | 'staff' | 'counters' | 'analytics' | 'settings';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:4000';

const NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'staff', label: 'Staff', icon: Users },
  { id: 'counters', label: 'Counters', icon: MonitorSmartphone },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const App: React.FC = () => {
  const [activeSection, setActiveSection] = useState<AdminSection>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  const checkHealth = useCallback(async () => {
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
      setHealthError('Backend API unreachable');
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return DEMO_STAFF_ROSTER;
    return DEMO_STAFF_ROSTER.filter(
      (member) =>
        member.name.toLowerCase().includes(q) ||
        member.code.toLowerCase().includes(q) ||
        member.counter.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  return (
    <div className="min-h-screen w-full p-4 md:p-6 bg-[var(--bg-outer)] text-[var(--text-primary)]">
      <div className="glass-surface mx-auto flex min-h-[calc(100vh-3rem)] max-w-6xl overflow-hidden rounded-[26px]">
        {/* Restrained Frosted Sidebar */}
        <aside className="hidden md:flex w-56 shrink-0 flex-col justify-between border-r border-[var(--border-divider)] p-4">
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
                <div className="text-[11px] text-[var(--text-secondary)]">Admin Portal</div>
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

          <GlassCard variant="secondary" padding="sm">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-start)]" strokeWidth={1.65} />
              <span>Centralized Core</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
              {health
                ? `API v${health.version} · DB ${health.database.status}`
                : healthError ?? 'Checking status...'}
            </p>
          </GlassCard>
        </aside>

        {/* Main Workspace */}
        <div className="flex flex-1 flex-col min-w-0">
          {/* Header Bar */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-divider)] px-6 py-4">
            <div className="flex items-center gap-3">
              <div>
                <h1 className="text-xl font-light tracking-[0.02em] text-[var(--text-primary)] capitalize">
                  {activeSection}
                </h1>
                <p className="text-xs text-[var(--text-secondary)]">
                  Unified glassmorphism design system · Shared with desktop workspace
                </p>
              </div>
              <DemoBadge label="Phase 1 Demo Preview" />
            </div>

            <div className="flex items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDiagnosticsOpen(true)}
                leftIcon={<Activity className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                System Health
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={healthLoading}
                onClick={() => void checkHealth()}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                Sync Status
              </Button>
              <ThemeToggle />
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
                  activeSection === item.id
                    ? 'btn-primary-pill'
                    : 'btn-secondary-pill'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <main className="flex-1 overflow-y-auto p-6 space-y-5">
            {activeSection === 'overview' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {DEMO_ADMIN_METRICS.map((metric) => (
                    <GlassCard key={metric.label} variant="primary" padding="md">
                      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                        {metric.label}
                      </p>
                      <div className="mt-2 text-3xl font-light tracking-[0.02em] text-[var(--text-primary)] tabular-nums">
                        {metric.value}
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{metric.detail}</p>
                    </GlassCard>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <GlassCard variant="primary" padding="md" className="lg:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <div>
                        <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                          Staff Activity Preview
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          Demonstration roster — real-time socket sync ready for Phase Two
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
                            <th className="py-2.5 px-3 font-medium text-right">Served</th>
                            <th className="py-2.5 pl-3 font-medium text-right">Avg Time</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-divider)] text-sm">
                          {filteredStaff.map((row) => (
                            <tr key={row.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                              <td className="py-3 pr-3">
                                <div className="font-medium text-[var(--text-primary)]">
                                  {row.name}
                                </div>
                                <div className="text-[11px] text-[var(--text-secondary)]">
                                  {row.code}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-xs text-[var(--text-secondary)]">
                                {row.counter}
                              </td>
                              <td className="py-3 px-3">
                                <StatusBadge
                                  label={row.status}
                                  tone={
                                    row.status === 'Available'
                                      ? 'positive'
                                      : row.status === 'Serving'
                                        ? 'warning'
                                        : 'neutral'
                                  }
                                />
                              </td>
                              <td className="py-3 px-3 text-right tabular-nums text-[var(--text-primary)]">
                                {row.servedToday}
                              </td>
                              <td className="py-3 pl-3 text-right tabular-nums text-xs text-[var(--text-secondary)]">
                                {row.avgTime}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </GlassCard>

                  <GlassCard variant="secondary" padding="md">
                    <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Counter Status Preview
                    </h2>
                    <div className="mt-3.5 space-y-2.5">
                      {DEMO_COUNTERS.map((counter) => (
                        <div
                          key={counter.id}
                          className="glass-card-primary flex items-center justify-between rounded-[14px] px-3.5 py-2.5"
                        >
                          <div>
                            <div className="text-sm font-medium text-[var(--text-primary)]">
                              {counter.label}
                            </div>
                            <div className="text-xs text-[var(--text-secondary)]">
                              {counter.staff}
                            </div>
                          </div>
                          <StatusBadge
                            label={counter.state}
                            tone={
                              counter.state === 'Open'
                                ? 'positive'
                                : counter.state === 'Busy'
                                  ? 'warning'
                                  : 'neutral'
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </GlassCard>
                </div>
              </>
            )}

            {activeSection === 'staff' && (
              <GlassCard variant="primary" padding="lg">
                <h2 className="text-sm font-medium text-[var(--text-primary)]">
                  Staff Management Foundation
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Staff CRUD workflows, attendance rules, and role-based permissions are deferred to
                  Phase Two per project restrictions. This view confirms consistent glassmorphism
                  surfaces and shared UI primitives.
                </p>
              </GlassCard>
            )}

            {activeSection === 'counters' && (
              <GlassCard variant="primary" padding="lg">
                <h2 className="text-sm font-medium text-[var(--text-primary)]">
                  Counter Allocation Foundation
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Counter assignment rules and real-time queue synchronization will connect to the
                  centralized Socket.IO channels once business specifications are finalized.
                </p>
              </GlassCard>
            )}

            {activeSection === 'analytics' && (
              <GlassCard variant="primary" padding="lg">
                <h2 className="text-sm font-medium text-[var(--text-primary)]">
                  Reports & Analytics Foundation
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Reporting metrics and staff performance calculations are intentionally omitted in
                  Phase One until business formulas are defined.
                </p>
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
                    Default. Preference persists across reloads.
                  </p>
                  <ThemeSelector />
                </GlassCard>

                <GlassCard variant="secondary" padding="lg">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-[var(--accent-start)]" strokeWidth={1.65} />
                    <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Centralized Backend
                    </h2>
                  </div>
                  <dl className="mt-3.5 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-[var(--text-secondary)]">Endpoint</dt>
                      <dd className="text-[var(--text-primary)]">{API_BASE_URL}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[var(--text-secondary)]">API Status</dt>
                      <dd className="text-[var(--text-primary)]">
                        {health ? health.status.toUpperCase() : healthError ?? 'Unknown'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[var(--text-secondary)]">PostgreSQL</dt>
                      <dd className="text-[var(--text-primary)]">
                        {health ? health.database.status : 'Unavailable'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[var(--text-secondary)]">Socket.IO Clients</dt>
                      <dd className="text-[var(--text-primary)] tabular-nums">
                        {health ? health.realtime.connectedClients : 0}
                      </dd>
                    </div>
                  </dl>
                </GlassCard>
              </div>
            )}
          </main>
        </div>
      </div>

      <ModalDialog
        open={diagnosticsOpen}
        onClose={() => setDiagnosticsOpen(false)}
        title="Centralized System Health"
        subtitle="Live response from /api/health"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDiagnosticsOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={healthLoading}
              onClick={() => void checkHealth()}
            >
              Refresh
            </Button>
          </>
        }
      >
        {health ? (
          <pre className="overflow-x-auto rounded-[14px] border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] p-3 text-xs text-[var(--text-primary)] tabular-nums">
            {JSON.stringify(health, null, 2)}
          </pre>
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">
            {healthError ?? 'No health data received yet.'} Start the backend with{' '}
            <code>npm run dev:server</code>.
          </p>
        )}
      </ModalDialog>
    </div>
  );
};
