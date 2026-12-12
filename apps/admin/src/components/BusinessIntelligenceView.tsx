import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  Lightbulb,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { Button, DemoBadge, GlassCard, ModalDialog } from '@oddform/ui';
import type {
  AnalyticsDashboardResponse,
  AnalyticsFilterParams,
  DemoCategoryConfig,
  StaffPerformanceMetrics,
} from '@oddform/types';
import { webApi } from '../api';
import {
  formatCurrencyINR,
  formatDurationVerbose,
  formatPercent,
} from '../utils/format';
import { AnalyticsFilterBar } from './AnalyticsFilterBar';
import { ExcelExportMenu } from './ExcelExportMenu';

export interface BusinessIntelligenceViewProps {
  token: string;
  filters: AnalyticsFilterParams;
  onFiltersChange: (next: AnalyticsFilterParams) => void;
  onClearFilters: () => void;
  categories?: DemoCategoryConfig;
  liveSyncNonce: number;
}

const CHART_PALETTE = [
  '#2989F8',
  '#7655F6',
  '#1F7A4C',
  '#E59400',
  '#E04F5F',
  '#0EA5E9',
  '#8B5CF6',
  '#14B8A6',
];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--bg-card-primary)',
  borderColor: 'var(--border-glass-subtle)',
  borderRadius: 12,
  fontSize: 12,
  color: 'var(--text-primary)',
};

export const BusinessIntelligenceView: React.FC<BusinessIntelligenceViewProps> = ({
  token,
  filters,
  onFiltersChange,
  onClearFilters,
  categories,
  liveSyncNonce,
}) => {
  const [analytics, setAnalytics] = useState<AnalyticsDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedStaff, setSelectedStaff] = useState<StaffPerformanceMetrics | null>(null);
  const [exportingStaff, setExportingStaff] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setError(null);
    try {
      const res = await webApi.getAnalytics(token, filters);
      setAnalytics(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compute analytics.');
    } finally {
      setLoading(false);
    }
  }, [token, filters]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics, liveSyncNonce]);

  const handleExportStaffReport = async (staff: StaffPerformanceMetrics) => {
    setExportingStaff(true);
    try {
      await webApi.downloadExcelReport(token, 'staff', {
        ...filters,
        staffId: staff.staffId,
      });
    } finally {
      setExportingStaff(false);
    }
  };

  const ca = analytics?.customerAnalytics;
  const ba = analytics?.businessAnalytics;
  const staffPerf = analytics?.staffPerformance ?? [];
  const charts = analytics?.charts;
  const insights = analytics?.insights ?? [];

  // Heatmap helper
  const heatmapDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const heatmapHours = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
  const maxHeat = Math.max(
    1,
    ...(charts?.dayHourHeatmap ?? []).map((cell) => cell.count),
  );

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-medium text-[var(--text-primary)]">
              Business Intelligence &amp; Analytics
            </h2>
            <DemoBadge label={analytics?.dateRange.label ?? 'Dynamic Analytics'} />
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Every metric, chart, and insight is dynamically computed from individual customer
            interaction records.
          </p>
        </div>

        <ExcelExportMenu token={token} filters={filters} />
      </div>

      {/* Filter Bar */}
      <AnalyticsFilterBar
        filters={filters}
        onChange={onFiltersChange}
        onClear={onClearFilters}
        categories={categories}
        totalMatching={analytics?.totalMatchingRecords}
      />

      {error && (
        <div className="rounded-[12px] border border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-4 py-2.5 text-xs text-[var(--status-danger)]">
          {error}
        </div>
      )}

      {loading && !analytics ? (
        <GlassCard variant="secondary" padding="lg">
          <p className="text-xs text-[var(--text-secondary)]">
            Calculating real-time analytics across customer interactions...
          </p>
        </GlassCard>
      ) : (
        <>
          {/* Customer Analytics KPI Grid (Phase 8) */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
              Customer &amp; Queue Analytics
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <GlassCard variant="primary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Customers Attended
                </p>
                <div className="mt-1 text-2xl font-light tabular-nums text-[var(--text-primary)]">
                  {ca?.totalCustomersAttended.toLocaleString('en-IN') ?? 0}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {ca?.completedSessions ?? 0} completed · {ca?.customersCurrentlyAttending ?? 0} live
                </p>
              </GlassCard>

              <GlassCard variant="primary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Currently Waiting
                </p>
                <div className="mt-1 text-2xl font-light tabular-nums text-orange-600 dark:text-orange-400">
                  {ca?.customersCurrentlyWaiting ?? 0}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Avg/day: {ca?.averageCustomersPerDay ?? 'N/A'}
                </p>
              </GlassCard>

              <GlassCard variant="primary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Avg Waiting Time
                </p>
                <div className="mt-1 text-2xl font-light tabular-nums text-[var(--text-primary)]">
                  {formatDurationVerbose(ca?.averageWaitingTimeSeconds)}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Abandonment: {formatPercent(ca?.customerAbandonmentRate)}
                </p>
              </GlassCard>

              <GlassCard variant="primary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Avg Service Time
                </p>
                <div className="mt-1 text-2xl font-light tabular-nums text-[var(--text-primary)]">
                  {formatDurationVerbose(ca?.averageServiceTimeSeconds)}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Min {formatDurationVerbose(ca?.shortestServiceDurationSeconds)} · Max{' '}
                  {formatDurationVerbose(ca?.longestServiceDurationSeconds)}
                </p>
              </GlassCard>

              <GlassCard variant="primary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Avg Total Visit
                </p>
                <div className="mt-1 text-2xl font-light tabular-nums text-[var(--text-primary)]">
                  {formatDurationVerbose(ca?.averageTotalVisitTimeSeconds)}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Arrival to completion
                </p>
              </GlassCard>

              <GlassCard variant="primary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Peak Traffic Window
                </p>
                <div className="mt-1 text-base font-medium text-[var(--accent-start)]">
                  {ca?.peakArrivalHour ?? 'N/A'}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Busiest: {ca?.busiestWorkingDay ?? 'N/A'}
                </p>
              </GlassCard>
            </div>
          </div>

          {/* Business & Sales Revenue KPI Grid (Phase 8) */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
              Sales &amp; Business Analytics
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <GlassCard variant="secondary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Filtered Sales Revenue
                </p>
                <div className="mt-1 text-xl font-medium tabular-nums text-[var(--text-primary)]">
                  {formatCurrencyINR(ba?.totalRecordedSalesRevenue)}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {ba?.successfulSalesCount ?? 0} purchases
                </p>
              </GlassCard>

              <GlassCard variant="secondary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Daily / Weekly Rev
                </p>
                <div className="mt-1 text-sm font-medium tabular-nums text-[var(--text-primary)]">
                  {formatCurrencyINR(ba?.dailySalesRevenue)}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  7d: {formatCurrencyINR(ba?.weeklySalesRevenue)}
                </p>
              </GlassCard>

              <GlassCard variant="secondary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Monthly Revenue (30d)
                </p>
                <div className="mt-1 text-xl font-light tabular-nums text-[var(--text-primary)]">
                  {formatCurrencyINR(ba?.monthlySalesRevenue)}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">Rolling 30 days</p>
              </GlassCard>

              <GlassCard variant="secondary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Sales Conversion
                </p>
                <div className="mt-1 text-2xl font-light tabular-nums text-[var(--status-positive)]">
                  {formatPercent(ba?.salesConversionRate)}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {ba?.successfulSalesCount ?? 0}/{ba?.eligibleSalesOpportunities ?? 0} eligible
                </p>
              </GlassCard>

              <GlassCard variant="secondary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Lost Opportunities
                </p>
                <div className="mt-1 text-2xl font-light tabular-nums text-[var(--status-danger)]">
                  {ba?.lostSalesOpportunities ?? 0}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                  Top: {ba?.mostCommonUnsuccessfulReason ?? 'N/A'}
                </p>
              </GlassCard>

              <GlassCard variant="secondary" padding="md">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Top Visit Purpose
                </p>
                <div className="mt-1 text-sm font-medium text-[var(--text-primary)] truncate">
                  {ba?.mostCommonVisitPurpose ?? 'N/A'}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">Most frequent category</p>
              </GlassCard>
            </div>
          </div>

          {/* Dynamic Business Insights (Phase 12) */}
          <GlassCard variant="primary" padding="md">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-[var(--accent-start)]" strokeWidth={1.75} />
                <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  Automated Business Insights
                </h3>
              </div>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Rule-based · Derived directly from filtered records
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {insights.map((ins) => (
                <div
                  key={ins.id}
                  className="glass-card-secondary rounded-[14px] p-3.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                      {ins.severity === 'warning' ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-[var(--status-warning)] shrink-0" />
                      ) : ins.severity === 'positive' ? (
                        <TrendingUp className="h-3.5 w-3.5 text-[var(--status-positive)] shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-start)] shrink-0" />
                      )}
                      <span>{ins.title}</span>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {ins.description}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-[var(--text-muted)]">
                    <span className="font-medium text-[var(--text-primary)] tabular-nums">
                      Metric: {ins.supportingMetric}
                    </span>
                    <span>Period: {ins.comparisonPeriod}</span>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>

          {/* Staff Performance Comparison Table (Phase 10) */}
          <GlassCard variant="primary" padding="md">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[var(--accent-start)]" strokeWidth={1.75} />
                <div>
                  <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    Staff Performance Comparison
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Click a staff column header or button to open their detailed individual report
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {staffPerf.map((sp) => (
                  <Button
                    key={sp.staffId}
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedStaff(sp)}
                  >
                    Inspect {sp.staffName}
                  </Button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-divider)] text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    <th className="py-2.5 pr-4 font-medium">Metric</th>
                    {staffPerf.map((sp) => (
                      <th key={sp.staffId} className="py-2.5 px-4 font-medium text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedStaff(sp)}
                          className="text-[var(--accent-start)] hover:underline cursor-pointer"
                        >
                          {sp.staffName} ({sp.counterLabel})
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-divider)] tabular-nums">
                  {[
                    {
                      label: 'Customers Attended (Completed)',
                      render: (sp: StaffPerformanceMetrics) =>
                        sp.totalCustomersHandled.toLocaleString('en-IN'),
                    },
                    {
                      label: 'Average Service Time',
                      render: (sp: StaffPerformanceMetrics) =>
                        formatDurationVerbose(sp.averageServiceDurationSeconds),
                    },
                    {
                      label: 'Average Waiting Time',
                      render: (sp: StaffPerformanceMetrics) =>
                        formatDurationVerbose(sp.averageWaitingDurationSeconds),
                    },
                    {
                      label: 'Total Successful Sales',
                      render: (sp: StaffPerformanceMetrics) =>
                        sp.successfulSalesCount.toLocaleString('en-IN'),
                    },
                    {
                      label: 'Sales Conversion Rate',
                      render: (sp: StaffPerformanceMetrics) =>
                        formatPercent(sp.salesConversionPercent),
                    },
                    {
                      label: 'Staff Utilization (Excl. Breaks)',
                      render: (sp: StaffPerformanceMetrics) =>
                        formatPercent(sp.staffUtilizationPercent),
                    },
                    {
                      label: 'Sales Revenue',
                      render: (sp: StaffPerformanceMetrics) =>
                        formatCurrencyINR(sp.totalSalesAmount),
                    },
                    {
                      label: 'Average Transaction Value',
                      render: (sp: StaffPerformanceMetrics) =>
                        formatCurrencyINR(sp.averageTransactionValue),
                    },
                    {
                      label: 'Customers Per Working Hour',
                      render: (sp: StaffPerformanceMetrics) =>
                        sp.customersPerWorkingHour !== null
                          ? `${sp.customersPerWorkingHour}/hr`
                          : 'N/A',
                    },
                    {
                      label: 'Customers Per Active Hour',
                      render: (sp: StaffPerformanceMetrics) =>
                        sp.customersPerActiveHour !== null
                          ? `${sp.customersPerActiveHour}/hr`
                          : 'N/A',
                    },
                    {
                      label: 'Follow-ups Pending (Overdue)',
                      render: (sp: StaffPerformanceMetrics) =>
                        `${sp.pendingFollowUps} (${sp.overdueFollowUps} overdue)`,
                    },
                  ].map((row) => (
                    <tr key={row.label} className="hover:bg-[var(--bg-hover)]">
                      <td className="py-2.5 pr-4 font-medium text-[var(--text-primary)]">
                        {row.label}
                      </td>
                      {staffPerf.map((sp) => (
                        <td
                          key={sp.staffId}
                          className="py-2.5 px-4 text-right text-[var(--text-primary)]"
                        >
                          {row.render(sp)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>

          {/* 12 Business Intelligence Charts (Phase 11) */}
          {charts && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--accent-start)]" strokeWidth={1.75} />
                <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  Interactive Business Intelligence Charts (12 Views)
                </h3>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* 1. Customer Traffic — Line Chart */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    1. Customer Traffic Trend (Daily Visits)
                  </h4>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={charts.customerTraffic}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-divider)" />
                        <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Line
                          type="monotone"
                          dataKey="customers"
                          name="Total Visits"
                          stroke="#2989F8"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="completed"
                          name="Completed"
                          stroke="#1F7A4C"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                {/* 2. Hourly Customer Distribution — Bar Chart */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    2. Hourly Customer Distribution (IST)
                  </h4>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts.hourlyDistribution}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-divider)" />
                        <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="customers" name="Arrivals" fill="#2989F8" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="sales" name="Sales" fill="#7655F6" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                {/* 3. Staff Performance Comparison — Grouped Bar Chart */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    3. Staff Performance Comparison
                  </h4>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts.staffComparison}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-divider)" />
                        <XAxis dataKey="staffName" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="customers" name="Customers" fill="#2989F8" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="sales" name="Sales" fill="#1F7A4C" radius={[6, 6, 0, 0]} />
                        <Bar
                          dataKey="conversionRate"
                          name="Conversion %"
                          fill="#7655F6"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                {/* 4. Sales Conversion — Donut Chart */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    4. Sales Conversion Breakdown
                  </h4>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={charts.salesConversion}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={3}
                        >
                          {charts.salesConversion.map((entry, idx) => (
                            <Cell
                              key={entry.name}
                              fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                {/* 5. Customer Visit Purpose — Donut Chart */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    5. Customer Visit Purpose Distribution
                  </h4>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={charts.visitPurpose}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={48}
                          outerRadius={80}
                          paddingAngle={2}
                        >
                          {charts.visitPurpose.map((entry, idx) => (
                            <Cell
                              key={entry.name}
                              fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Legend wrapperStyle={{ fontSize: 10 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                {/* 6. Daily Sales Revenue — Area Chart */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    6. Daily Sales Revenue (₹ INR)
                  </h4>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={charts.dailySalesRevenue}>
                        <defs>
                          <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2989F8" stopOpacity={0.38} />
                            <stop offset="95%" stopColor="#7655F6" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-divider)" />
                        <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip
                          contentStyle={TOOLTIP_STYLE}
                          formatter={(val: unknown) => [
                            formatCurrencyINR(Number(val)),
                            'Revenue',
                          ]}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#2989F8"
                          fill="url(#revGrad)"
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                {/* 7. Average Waiting Time — Line Chart */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    7. Average Customer Waiting Time (Minutes)
                  </h4>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={charts.averageWaitingTime}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-divider)" />
                        <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} unit="m" />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Line
                          type="monotone"
                          dataKey="avgWaitMinutes"
                          name="Avg Wait (min)"
                          stroke="#E59400"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                {/* 8. Staff Utilization — Horizontal Bar Chart */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    8. Staff Utilization (% of Working Hours Excl. Breaks)
                  </h4>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts.staffUtilization} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-divider)" />
                        <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 10 }} />
                        <YAxis type="category" dataKey="staffName" width={60} tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Bar
                          dataKey="utilizationPercent"
                          name="Utilization %"
                          fill="#7655F6"
                          radius={[0, 8, 8, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                {/* 9. Counter Performance — Bar Chart */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    9. Counter Performance Comparison
                  </h4>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts.counterPerformance}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-divider)" />
                        <XAxis dataKey="counterLabel" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="customers" name="Completed" fill="#2989F8" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="sales" name="Sales" fill="#1F7A4C" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                {/* 10. Unsuccessful Sale Reasons — Bar Chart */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    10. Unsuccessful Sale Reasons
                  </h4>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts.unsuccessfulSaleReasons} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-divider)" />
                        <XAxis type="number" tick={{ fontSize: 10 }} />
                        <YAxis
                          type="category"
                          dataKey="reason"
                          width={130}
                          tick={{ fontSize: 10 }}
                        />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Bar dataKey="count" name="Lost Sales" fill="#E04F5F" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                {/* 11. Customer Traffic by Day and Hour — Heatmap */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    11. Customer Traffic Heatmap (Day × Hour IST)
                  </h4>
                  <div className="overflow-x-auto">
                    <div className="min-w-[440px]">
                      <div className="grid grid-cols-[44px_repeat(12,1fr)] gap-1 text-[9px] text-[var(--text-secondary)] mb-1">
                        <div />
                        {heatmapHours.map((h) => (
                          <div key={h} className="text-center">
                            {h > 12 ? `${h - 12}P` : h === 12 ? '12P' : `${h}A`}
                          </div>
                        ))}
                      </div>
                      {heatmapDays.map((day) => (
                        <div
                          key={day}
                          className="grid grid-cols-[44px_repeat(12,1fr)] gap-1 items-center mb-1"
                        >
                          <div className="text-[10px] font-medium text-[var(--text-secondary)]">
                            {day}
                          </div>
                          {heatmapHours.map((h) => {
                            const cell = charts.dayHourHeatmap.find(
                              (c) => c.day === day && c.hour === h,
                            );
                            const count = cell?.count ?? 0;
                            const intensity = count / maxHeat;
                            return (
                              <div
                                key={`${day}-${h}`}
                                title={`${day} ${h}:00 IST — ${count} visits`}
                                className="h-6 rounded-[6px] flex items-center justify-center text-[9px] tabular-nums transition-transform hover:scale-105"
                                style={{
                                  backgroundColor:
                                    count === 0
                                      ? 'var(--bg-card-secondary-glass)'
                                      : `rgba(41, 137, 248, ${0.18 + intensity * 0.78})`,
                                  color: intensity > 0.55 ? '#FFFFFF' : 'var(--text-primary)',
                                }}
                              >
                                {count > 0 ? count : ''}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </GlassCard>

                {/* 12. Follow-up Conversion — Funnel Chart */}
                <GlassCard variant="primary" padding="md">
                  <h4 className="text-xs font-medium text-[var(--text-primary)] mb-3">
                    12. Follow-up Conversion Funnel
                  </h4>
                  <div className="space-y-2.5 pt-2">
                    {charts.followUpFunnel.map((stage, idx) => {
                      const topVal = Math.max(1, charts.followUpFunnel[0]?.count ?? 1);
                      const widthPct = Math.max(14, Math.round((stage.count / topVal) * 100));
                      return (
                        <div key={stage.stage} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[var(--text-primary)]">{stage.stage}</span>
                            <span className="font-medium tabular-nums text-[var(--text-primary)]">
                              {stage.count}
                            </span>
                          </div>
                          <div className="h-6 w-full rounded-full bg-[var(--bg-card-secondary-glass)] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${widthPct}%`,
                                background:
                                  idx === 0
                                    ? '#2989F8'
                                    : idx === 1
                                      ? '#E59400'
                                      : idx === 2
                                        ? '#7655F6'
                                        : '#1F7A4C',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </GlassCard>
              </div>
            </div>
          )}
        </>
      )}

      {/* Individual Staff Performance Report Modal (Phase 10) */}
      <ModalDialog
        open={Boolean(selectedStaff)}
        onClose={() => setSelectedStaff(null)}
        title={
          selectedStaff
            ? `${selectedStaff.staffName} — Individual Performance Report`
            : 'Staff Report'
        }
        subtitle={
          selectedStaff
            ? `${selectedStaff.counterLabel} · ${selectedStaff.staffCode} · ${analytics?.dateRange.label ?? ''}`
            : undefined
        }
        footer={
          <div className="flex items-center gap-2">
            {selectedStaff && (
              <Button
                variant="secondary"
                size="sm"
                loading={exportingStaff}
                onClick={() => void handleExportStaffReport(selectedStaff)}
                leftIcon={<Download className="h-3.5 w-3.5" />}
              >
                Download {selectedStaff.staffName} Excel
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={() => setSelectedStaff(null)}>
              Close
            </Button>
          </div>
        }
      >
        {selectedStaff && (
          <div className="space-y-4 text-xs max-h-[65vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] p-2.5">
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Handled</div>
                <div className="text-lg font-light tabular-nums">
                  {selectedStaff.totalCustomersHandled}
                </div>
              </div>
              <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] p-2.5">
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Avg Service</div>
                <div className="text-lg font-light tabular-nums">
                  {formatDurationVerbose(selectedStaff.averageServiceDurationSeconds)}
                </div>
              </div>
              <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] p-2.5">
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Conversion</div>
                <div className="text-lg font-light tabular-nums text-[var(--status-positive)]">
                  {formatPercent(selectedStaff.salesConversionPercent)}
                </div>
              </div>
              <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] p-2.5">
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Revenue</div>
                <div className="text-base font-medium tabular-nums">
                  {formatCurrencyINR(selectedStaff.totalSalesAmount)}
                </div>
              </div>
              <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] p-2.5">
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Utilization</div>
                <div className="text-lg font-light tabular-nums">
                  {formatPercent(selectedStaff.staffUtilizationPercent)}
                </div>
              </div>
              <div className="rounded-[12px] bg-[var(--bg-card-secondary-glass)] p-2.5">
                <div className="text-[10px] uppercase text-[var(--text-secondary)]">Follow-ups</div>
                <div className="text-base font-medium tabular-nums">
                  {selectedStaff.pendingFollowUps} pending · {selectedStaff.completedFollowUps} done
                </div>
              </div>
            </div>

            <div>
              <h5 className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1.5">
                Service Duration Distribution
              </h5>
              <div className="grid grid-cols-5 gap-1.5 text-center">
                {selectedStaff.durationDistribution.map((b) => (
                  <div
                    key={b.bucket}
                    className="rounded-[10px] bg-[var(--bg-card-secondary-glass)] py-2 px-1"
                  >
                    <div className="text-sm font-medium tabular-nums">{b.count}</div>
                    <div className="text-[10px] text-[var(--text-secondary)]">{b.bucket}</div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h5 className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1.5">
                Visit Purpose Breakdown
              </h5>
              <div className="space-y-1">
                {selectedStaff.purposeBreakdown.slice(0, 6).map((p) => (
                  <div
                    key={p.purpose}
                    className="flex items-center justify-between rounded-[10px] bg-[var(--bg-card-secondary-glass)] px-3 py-1.5"
                  >
                    <span>{p.purpose}</span>
                    <span className="tabular-nums text-[var(--text-secondary)]">
                      {p.count} visits · {p.sales} sales
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
