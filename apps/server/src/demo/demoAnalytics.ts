import type {
  AnalyticsChartsPayload,
  AnalyticsDashboardResponse,
  AnalyticsFilterParams,
  BusinessAnalyticsSummary,
  BusinessInsight,
  CustomerAnalyticsSummary,
  CustomerInteractionRecord,
  DateFilterPreset,
  DemoAccountId,
  StaffDailyActivityRecord,
  StaffPerformanceMetrics,
} from '@oddform/types';
import {
  addDaysToDateStr,
  formatISTDate,
  getDayOfWeek,
  NON_SALES_PURPOSES,
} from './demoSeedGenerator.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const FULL_DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export interface ResolvedDateRange {
  preset: DateFilterPreset;
  startDate: string;
  endDate: string;
  label: string;
}

export function resolveDateRange(
  filters: AnalyticsFilterParams,
  nowDate: Date = new Date(),
): ResolvedDateRange {
  const today = formatISTDate(nowDate);
  const preset: DateFilterPreset = filters.datePreset ?? 'last_30_days';

  switch (preset) {
    case 'today':
      return { preset, startDate: today, endDate: today, label: `Today (${today})` };
    case 'yesterday': {
      const y = addDaysToDateStr(today, -1);
      return { preset, startDate: y, endDate: y, label: `Yesterday (${y})` };
    }
    case 'last_7_days': {
      const start = addDaysToDateStr(today, -6);
      return { preset, startDate: start, endDate: today, label: `Last 7 Days (${start} to ${today})` };
    }
    case 'last_15_days': {
      const start = addDaysToDateStr(today, -14);
      return { preset, startDate: start, endDate: today, label: `Last 15 Days (${start} to ${today})` };
    }
    case 'last_30_days': {
      const start = addDaysToDateStr(today, -29);
      return { preset, startDate: start, endDate: today, label: `Last 30 Days (${start} to ${today})` };
    }
    case 'this_week': {
      const dow = getDayOfWeek(today); // 0=Sun..6=Sat; week starts Mon
      const diffToMon = dow === 0 ? -6 : 1 - dow;
      const start = addDaysToDateStr(today, diffToMon);
      return { preset, startDate: start, endDate: today, label: `This Week (${start} to ${today})` };
    }
    case 'this_month': {
      const start = `${today.slice(0, 7)}-01`;
      return { preset, startDate: start, endDate: today, label: `This Month (${start} to ${today})` };
    }
    case 'previous_month': {
      const parts = today.split('-').map(Number);
      const y = parts[0] ?? 2026;
      const m = parts[1] ?? 1;
      const prevYear = m === 1 ? y - 1 : y;
      const prevMonth = m === 1 ? 12 : m - 1;
      const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
      const start = `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`;
      const end = `${prevYear}-${String(prevMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return { preset, startDate: start, endDate: end, label: `Previous Month (${start} to ${end})` };
    }
    case 'custom': {
      const start = filters.startDate && /^\d{4}-\d{2}-\d{2}$/.test(filters.startDate)
        ? filters.startDate
        : addDaysToDateStr(today, -29);
      const end = filters.endDate && /^\d{4}-\d{2}-\d{2}$/.test(filters.endDate)
        ? filters.endDate
        : today;
      const safeStart = start <= end ? start : end;
      const safeEnd = start <= end ? end : start;
      return {
        preset,
        startDate: safeStart,
        endDate: safeEnd,
        label: `Custom (${safeStart} to ${safeEnd})`,
      };
    }
    case 'all':
    default: {
      const start = addDaysToDateStr(today, -365);
      return { preset: 'all', startDate: start, endDate: today, label: 'All Recorded Dates' };
    }
  }
}

export function isCompletedInteraction(r: CustomerInteractionRecord): boolean {
  return (
    (r.status === 'COMPLETED' || r.status === 'FOLLOW_UP_REQUIRED') &&
    r.serviceStartTime !== null &&
    r.serviceEndTime !== null
  );
}

export function isEligibleSalesOpportunity(r: CustomerInteractionRecord): boolean {
  if (!isCompletedInteraction(r)) return false;
  if (r.purchaseStatus === 'PURCHASED') return true;
  if (NON_SALES_PURPOSES.has(r.visitPurpose)) return false;
  if (r.purchaseStatus === 'NOT_APPLICABLE') return false;
  return true;
}

function getISTHour(iso: string): number {
  const dt = new Date(new Date(iso).getTime() + IST_OFFSET_MS);
  return dt.getUTCHours();
}

function formatHourRange(hour: number): string {
  const fmt = (h: number) => {
    const normalized = ((h % 24) + 24) % 24;
    const suffix = normalized >= 12 ? 'PM' : 'AM';
    const h12 = normalized % 12 === 0 ? 12 : normalized % 12;
    return `${h12} ${suffix}`;
  };
  return `${fmt(hour)} – ${fmt(hour + 1)}`;
}

function formatHourShort(hour: number): string {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}${suffix}`;
}

export function filterInteractions(
  records: CustomerInteractionRecord[],
  filters: AnalyticsFilterParams,
  nowDate: Date = new Date(),
  enforceStaffId?: DemoAccountId,
): { filtered: CustomerInteractionRecord[]; dateRange: ResolvedDateRange } {
  const dateRange = resolveDateRange(filters, nowDate);
  const todayStr = formatISTDate(nowDate);
  const q = filters.search?.trim().toLowerCase() ?? '';

  const filtered = records.filter((r) => {
    if (enforceStaffId && r.staffId !== enforceStaffId) {
      return false;
    }
    if (dateRange.preset !== 'all') {
      if (r.date < dateRange.startDate || r.date > dateRange.endDate) {
        return false;
      }
    }
    if (filters.staffId && filters.staffId !== 'all' && r.staffId !== filters.staffId) {
      return false;
    }
    if (filters.counterId && filters.counterId !== 'all' && r.counterId !== filters.counterId) {
      return false;
    }
    if (filters.visitPurpose && filters.visitPurpose !== 'all' && r.visitPurpose !== filters.visitPurpose) {
      return false;
    }
    if (filters.serviceOutcome && filters.serviceOutcome !== 'all' && r.serviceOutcome !== filters.serviceOutcome) {
      return false;
    }
    if (filters.purchaseStatus && filters.purchaseStatus !== 'all' && r.purchaseStatus !== filters.purchaseStatus) {
      return false;
    }
    if (filters.status && filters.status !== 'all' && r.status !== filters.status) {
      return false;
    }
    if (filters.followUpStatus && filters.followUpStatus !== 'all') {
      const isOverdue = Boolean(r.followUpRequired && !r.followUpCompleted && r.followUpDate && r.followUpDate < todayStr);
      const isPending = Boolean(r.followUpRequired && !r.followUpCompleted);
      if (filters.followUpStatus === 'required' && !r.followUpRequired) return false;
      if (filters.followUpStatus === 'pending' && !isPending) return false;
      if (filters.followUpStatus === 'completed' && !(r.followUpRequired && r.followUpCompleted)) return false;
      if (filters.followUpStatus === 'overdue' && !isOverdue) return false;
      if (filters.followUpStatus === 'none' && r.followUpRequired) return false;
    }
    if (filters.minWaitSeconds !== undefined) {
      if (r.waitingDurationSeconds === null || r.waitingDurationSeconds < filters.minWaitSeconds) return false;
    }
    if (filters.maxWaitSeconds !== undefined) {
      if (r.waitingDurationSeconds === null || r.waitingDurationSeconds > filters.maxWaitSeconds) return false;
    }
    if (filters.minServiceSeconds !== undefined) {
      if (r.serviceDurationSeconds === null || r.serviceDurationSeconds < filters.minServiceSeconds) return false;
    }
    if (filters.maxServiceSeconds !== undefined) {
      if (r.serviceDurationSeconds === null || r.serviceDurationSeconds > filters.maxServiceSeconds) return false;
    }
    if (filters.minAmount !== undefined) {
      if (r.purchaseAmount === null || r.purchaseAmount < filters.minAmount) return false;
    }
    if (filters.maxAmount !== undefined) {
      if (r.purchaseAmount === null || r.purchaseAmount > filters.maxAmount) return false;
    }
    if (q) {
      const matches =
        r.visitId.toLowerCase().includes(q) ||
        r.tokenNumber.toLowerCase().includes(q) ||
        r.staffName.toLowerCase().includes(q) ||
        r.counterLabel.toLowerCase().includes(q) ||
        r.visitPurpose.toLowerCase().includes(q) ||
        (r.serviceOutcome ?? '').toLowerCase().includes(q) ||
        r.remarks.toLowerCase().includes(q);
      if (!matches) return false;
    }
    return true;
  });

  return { filtered, dateRange };
}

function safeAvg(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return Math.round(sum / values.length);
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

const STAFF_ROSTER: Array<{
  staffId: DemoAccountId;
  staffName: string;
  staffCode: string;
  counterId: string;
  counterLabel: string;
}> = [
  {
    staffId: 'demo-staff-01',
    staffName: 'Anu',
    staffCode: 'STF-01',
    counterId: 'counter-01',
    counterLabel: 'Counter 01',
  },
  {
    staffId: 'demo-staff-02',
    staffName: 'Joel',
    staffCode: 'STF-02',
    counterId: 'counter-02',
    counterLabel: 'Counter 02',
  },
];

export function computeAnalyticsDashboard(
  allInteractions: CustomerInteractionRecord[],
  allStaffActivities: StaffDailyActivityRecord[],
  filters: AnalyticsFilterParams,
  nowDate: Date = new Date(),
  enforceStaffId?: DemoAccountId,
): AnalyticsDashboardResponse {
  const { filtered, dateRange } = filterInteractions(allInteractions, filters, nowDate, enforceStaffId);
  const todayStr = formatISTDate(nowDate);

  const completedRecords = filtered.filter(isCompletedInteraction);
  const waitingNow = filtered.filter((r) => r.status === 'WAITING').length;
  const attendingNow = filtered.filter((r) => r.status === 'ATTENDING').length;
  const attendedRecords = filtered.filter(
    (r) => isCompletedInteraction(r) || r.status === 'ATTENDING',
  );

  // Valid durations (exclude null / negative)
  const validWaitDurations = filtered
    .map((r) => r.waitingDurationSeconds)
    .filter((v): v is number => v !== null && v >= 0);

  const validServiceDurations = completedRecords
    .map((r) => r.serviceDurationSeconds)
    .filter((v): v is number => v !== null && v > 0);

  const validTotalDurations = completedRecords
    .map((r) => r.totalVisitDurationSeconds)
    .filter((v): v is number => v !== null && v > 0);

  // Abandonment rate: customers who left before service / total registered customer arrivals * 100
  const registeredArrivals = filtered.filter((r) => r.arrivalTime !== null);
  const leftBeforeService = registeredArrivals.filter(
    (r) => r.status === 'CUSTOMER_LEFT' && r.serviceStartTime === null,
  );
  const abandonmentRate =
    registeredArrivals.length > 0
      ? round1((leftBeforeService.length / registeredArrivals.length) * 100)
      : null;

  // Distinct dates in filtered records for avg customers per day
  const uniqueDates = new Set(filtered.map((r) => r.date));
  const avgCustomersPerDay =
    uniqueDates.size > 0 ? round1(filtered.length / uniqueDates.size) : null;

  // Peak arrival hour & busiest working day
  const hourBuckets = new Map<
    number,
    { arrivals: number; completed: number; waits: number[]; sales: number; revenue: number }
  >();
  for (let h = 9; h <= 20; h += 1) {
    hourBuckets.set(h, { arrivals: 0, completed: 0, waits: [], sales: 0, revenue: 0 });
  }

  const dayOfWeekBuckets = new Map<
    number,
    { customers: number; completed: number; sales: number; revenue: number }
  >();
  for (let d = 0; d < 7; d += 1) {
    dayOfWeekBuckets.set(d, { customers: 0, completed: 0, sales: 0, revenue: 0 });
  }

  const dayHourCounts = new Map<string, number>();

  for (const r of filtered) {
    const ts = r.arrivalTime ?? r.serviceStartTime ?? r.createdAt;
    const h = getISTHour(ts);
    const hb = hourBuckets.get(h);
    if (hb) {
      hb.arrivals += 1;
      if (isCompletedInteraction(r)) hb.completed += 1;
      if (r.waitingDurationSeconds !== null && r.waitingDurationSeconds >= 0) {
        hb.waits.push(r.waitingDurationSeconds);
      }
      if (r.purchaseStatus === 'PURCHASED') {
        hb.sales += 1;
        hb.revenue += r.purchaseAmount ?? 0;
      }
    }

    const dow = getDayOfWeek(r.date);
    const db = dayOfWeekBuckets.get(dow);
    if (db) {
      db.customers += 1;
      if (isCompletedInteraction(r)) db.completed += 1;
      if (r.purchaseStatus === 'PURCHASED') {
        db.sales += 1;
        db.revenue += r.purchaseAmount ?? 0;
      }
    }

    if (h >= 9 && h <= 20) {
      const key = `${dow}-${h}`;
      dayHourCounts.set(key, (dayHourCounts.get(key) ?? 0) + 1);
    }
  }

  let peakHour: number | null = null;
  let peakHourCount = 0;
  for (const [h, stats] of hourBuckets.entries()) {
    if (stats.arrivals > peakHourCount) {
      peakHourCount = stats.arrivals;
      peakHour = h;
    }
  }

  let busiestDow: number | null = null;
  let busiestDowCount = 0;
  for (const [d, stats] of dayOfWeekBuckets.entries()) {
    if (stats.customers > busiestDowCount) {
      busiestDowCount = stats.customers;
      busiestDow = d;
    }
  }

  const customerAnalytics: CustomerAnalyticsSummary = {
    totalCustomersAttended: attendedRecords.length,
    customersCurrentlyWaiting: waitingNow,
    customersCurrentlyAttending: attendingNow,
    completedSessions: completedRecords.length,
    averageWaitingTimeSeconds: safeAvg(validWaitDurations),
    averageServiceTimeSeconds: safeAvg(validServiceDurations),
    averageTotalVisitTimeSeconds: safeAvg(validTotalDurations),
    longestServiceDurationSeconds:
      validServiceDurations.length > 0 ? Math.max(...validServiceDurations) : null,
    shortestServiceDurationSeconds:
      validServiceDurations.length > 0 ? Math.min(...validServiceDurations) : null,
    averageCustomersPerDay: avgCustomersPerDay,
    peakArrivalHour: peakHour !== null ? formatHourRange(peakHour) : null,
    busiestWorkingDay: busiestDow !== null ? (FULL_DAY_NAMES[busiestDow] ?? null) : null,
    customerAbandonmentRate: abandonmentRate,
  };

  // Filter staff activities to the same date range
  const filteredActivities = allStaffActivities.filter((a) => {
    if (enforceStaffId && a.staffId !== enforceStaffId) return false;
    if (filters.staffId && filters.staffId !== 'all' && a.staffId !== filters.staffId) return false;
    if (dateRange.preset !== 'all') {
      if (a.date < dateRange.startDate || a.date > dateRange.endDate) return false;
    }
    return true;
  });

  // Compute per-staff performance metrics
  const visibleRoster = STAFF_ROSTER.filter((s) => {
    if (enforceStaffId) return s.staffId === enforceStaffId;
    if (filters.staffId && filters.staffId !== 'all') return s.staffId === filters.staffId;
    return true;
  });

  const staffPerformance: StaffPerformanceMetrics[] = visibleRoster.map((member) => {
    const memberRecords = filtered.filter((r) => r.staffId === member.staffId);
    const memberCompleted = memberRecords.filter(isCompletedInteraction);
    const memberActs = filteredActivities.filter((a) => a.staffId === member.staffId);

    const serviceSecs = memberCompleted
      .map((r) => r.serviceDurationSeconds)
      .filter((v): v is number => v !== null && v > 0);
    const waitSecs = memberRecords
      .map((r) => r.waitingDurationSeconds)
      .filter((v): v is number => v !== null && v >= 0);

    const totalHandlingSeconds = serviceSecs.reduce((a, b) => a + b, 0);
    const totalLoggedInSeconds = memberActs.reduce((a, b) => a + b.loggedInSeconds, 0);
    const totalBreakSeconds = memberActs.reduce((a, b) => a + b.breakSeconds, 0);
    const workingExclBreaks = Math.max(0, totalLoggedInSeconds - totalBreakSeconds);
    const totalAvailableSeconds = Math.max(0, workingExclBreaks - totalHandlingSeconds);

    const staffUtilizationPercent =
      workingExclBreaks > 0
        ? round1(Math.min(100, (totalHandlingSeconds / workingExclBreaks) * 100))
        : null;

    const customersPerWorkingHour =
      workingExclBreaks > 0
        ? round1(memberCompleted.length / (workingExclBreaks / 3600))
        : null;

    const customersPerActiveHour =
      totalHandlingSeconds > 0
        ? round1(memberCompleted.length / (totalHandlingSeconds / 3600))
        : null;

    const eligibleSales = memberCompleted.filter(isEligibleSalesOpportunity);
    const successfulSales = memberCompleted.filter((r) => r.purchaseStatus === 'PURCHASED');
    const purchasesWithAmount = successfulSales.filter(
      (r) => r.purchaseAmount !== null && r.purchaseAmount > 0,
    );
    const totalSalesAmount = purchasesWithAmount.reduce(
      (sum, r) => sum + (r.purchaseAmount ?? 0),
      0,
    );
    const salesConversionPercent =
      eligibleSales.length > 0
        ? round1((successfulSales.length / eligibleSales.length) * 100)
        : null;
    const averageTransactionValue =
      purchasesWithAmount.length > 0
        ? Math.round(totalSalesAmount / purchasesWithAmount.length)
        : null;

    const followUps = memberRecords.filter((r) => r.followUpRequired);
    const pendingFollowUps = followUps.filter((r) => !r.followUpCompleted).length;
    const completedFollowUps = followUps.filter((r) => r.followUpCompleted).length;
    const overdueFollowUps = followUps.filter(
      (r) => !r.followUpCompleted && r.followUpDate !== null && r.followUpDate < todayStr,
    ).length;

    // Purpose breakdown
    const purposeMap = new Map<string, { count: number; sales: number }>();
    for (const r of memberCompleted) {
      const cur = purposeMap.get(r.visitPurpose) ?? { count: 0, sales: 0 };
      cur.count += 1;
      if (r.purchaseStatus === 'PURCHASED') cur.sales += 1;
      purposeMap.set(r.visitPurpose, cur);
    }
    const purposeBreakdown = Array.from(purposeMap.entries())
      .map(([purpose, v]) => ({ purpose, count: v.count, sales: v.sales }))
      .sort((a, b) => b.count - a.count);

    // Duration distribution buckets
    const buckets: [
      { bucket: string; count: number },
      { bucket: string; count: number },
      { bucket: string; count: number },
      { bucket: string; count: number },
      { bucket: string; count: number },
    ] = [
      { bucket: '< 5m', count: 0 },
      { bucket: '5–8m', count: 0 },
      { bucket: '8–12m', count: 0 },
      { bucket: '12–15m', count: 0 },
      { bucket: '> 15m', count: 0 },
    ];
    for (const s of serviceSecs) {
      const m = s / 60;
      if (m < 5) buckets[0].count += 1;
      else if (m < 8) buckets[1].count += 1;
      else if (m < 12) buckets[2].count += 1;
      else if (m < 15) buckets[3].count += 1;
      else buckets[4].count += 1;
    }

    // Daily trend
    const dailyMap = new Map<
      string,
      { customers: number; sales: number; revenue: number; durations: number[] }
    >();
    for (const r of memberCompleted) {
      const cur = dailyMap.get(r.date) ?? { customers: 0, sales: 0, revenue: 0, durations: [] };
      cur.customers += 1;
      if (r.purchaseStatus === 'PURCHASED') {
        cur.sales += 1;
        cur.revenue += r.purchaseAmount ?? 0;
      }
      if (r.serviceDurationSeconds !== null && r.serviceDurationSeconds > 0) {
        cur.durations.push(r.serviceDurationSeconds);
      }
      dailyMap.set(r.date, cur);
    }
    const dailyTrend = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => ({
        date,
        customers: v.customers,
        sales: v.sales,
        revenue: v.revenue,
        avgServiceSeconds: safeAvg(v.durations),
      }));

    return {
      staffId: member.staffId,
      staffName: member.staffName,
      staffCode: member.staffCode,
      counterId: member.counterId,
      counterLabel: member.counterLabel,
      totalCustomersHandled: memberCompleted.length,
      averageServiceDurationSeconds: safeAvg(serviceSecs),
      averageWaitingDurationSeconds: safeAvg(waitSecs),
      customersPerActiveHour,
      customersPerWorkingHour,
      totalHandlingSeconds,
      totalAvailableSeconds,
      totalBreakSeconds,
      totalLoggedInSeconds,
      staffUtilizationPercent,
      eligibleSalesOpportunities: eligibleSales.length,
      successfulSalesCount: successfulSales.length,
      salesConversionPercent,
      totalSalesAmount,
      averageTransactionValue,
      pendingFollowUps,
      completedFollowUps,
      overdueFollowUps,
      purposeBreakdown,
      durationDistribution: buckets,
      dailyTrend,
    };
  });

  // Business Analytics
  const allEligibleSales = completedRecords.filter(isEligibleSalesOpportunity);
  const allSuccessfulSales = completedRecords.filter((r) => r.purchaseStatus === 'PURCHASED');
  const lostSales = allEligibleSales.filter((r) => r.purchaseStatus !== 'PURCHASED');

  const totalRecordedSalesRevenue = allSuccessfulSales.reduce(
    (sum, r) => sum + (r.purchaseAmount ?? 0),
    0,
  );

  // Daily / Weekly / Monthly revenue relative to today (scoped by staff if enforced)
  const scopedAll = enforceStaffId
    ? allInteractions.filter((r) => r.staffId === enforceStaffId)
    : allInteractions;
  const weekStart = addDaysToDateStr(todayStr, -6);
  const monthStart = addDaysToDateStr(todayStr, -29);

  const dailySalesRevenue = scopedAll
    .filter((r) => r.date === todayStr && r.purchaseStatus === 'PURCHASED')
    .reduce((sum, r) => sum + (r.purchaseAmount ?? 0), 0);
  const weeklySalesRevenue = scopedAll
    .filter((r) => r.date >= weekStart && r.date <= todayStr && r.purchaseStatus === 'PURCHASED')
    .reduce((sum, r) => sum + (r.purchaseAmount ?? 0), 0);
  const monthlySalesRevenue = scopedAll
    .filter((r) => r.date >= monthStart && r.date <= todayStr && r.purchaseStatus === 'PURCHASED')
    .reduce((sum, r) => sum + (r.purchaseAmount ?? 0), 0);

  const salesConversionRate =
    allEligibleSales.length > 0
      ? round1((allSuccessfulSales.length / allEligibleSales.length) * 100)
      : null;

  // Purpose counts & unsuccessful reason counts
  const purposeCounts = new Map<string, number>();
  const lostReasonCounts = new Map<string, number>();
  for (const r of filtered) {
    purposeCounts.set(r.visitPurpose, (purposeCounts.get(r.visitPurpose) ?? 0) + 1);
    if (r.unsuccessfulSaleReason) {
      lostReasonCounts.set(
        r.unsuccessfulSaleReason,
        (lostReasonCounts.get(r.unsuccessfulSaleReason) ?? 0) + 1,
      );
    }
  }

  const sortedPurposes = Array.from(purposeCounts.entries()).sort((a, b) => b[1] - a[1]);
  const sortedLostReasons = Array.from(lostReasonCounts.entries()).sort((a, b) => b[1] - a[1]);

  // Counter distribution
  const counterDistribution = staffPerformance.map((sp) => {
    const cRecs = filtered.filter((r) => r.counterId === sp.counterId);
    return {
      counterId: sp.counterId,
      counterLabel: sp.counterLabel,
      customers: cRecs.length,
      completed: sp.totalCustomersHandled,
      avgServiceSeconds: sp.averageServiceDurationSeconds,
      avgWaitSeconds: sp.averageWaitingDurationSeconds,
      sales: sp.successfulSalesCount,
      revenue: sp.totalSalesAmount,
      utilizationPercent: sp.staffUtilizationPercent,
    };
  });

  const hourlyDistribution = Array.from(hourBuckets.entries()).map(([hour, stats]) => ({
    hour,
    label: formatHourShort(hour),
    arrivals: stats.arrivals,
    completed: stats.completed,
    avgWaitSeconds: safeAvg(stats.waits),
    sales: stats.sales,
    revenue: stats.revenue,
  }));

  const dayWiseDistribution = [1, 2, 3, 4, 5, 6, 0].map((dow) => {
    const stats = dayOfWeekBuckets.get(dow)!;
    return {
      dayOfWeek: DAY_NAMES[dow] ?? 'Day',
      customers: stats.customers,
      completed: stats.completed,
      sales: stats.sales,
      revenue: stats.revenue,
    };
  });

  const staffSalesContribution = staffPerformance.map((sp) => ({
    staffId: sp.staffId,
    staffName: sp.staffName,
    salesCount: sp.successfulSalesCount,
    revenue: sp.totalSalesAmount,
    sharePercent:
      totalRecordedSalesRevenue > 0
        ? round1((sp.totalSalesAmount / totalRecordedSalesRevenue) * 100)
        : 0,
  }));

  const businessAnalytics: BusinessAnalyticsSummary = {
    totalRecordedSalesRevenue,
    dailySalesRevenue,
    weeklySalesRevenue,
    monthlySalesRevenue,
    salesConversionRate,
    eligibleSalesOpportunities: allEligibleSales.length,
    successfulSalesCount: allSuccessfulSales.length,
    lostSalesOpportunities: lostSales.length,
    mostCommonVisitPurpose: sortedPurposes[0]?.[0] ?? null,
    mostCommonUnsuccessfulReason: sortedLostReasons[0]?.[0] ?? null,
    counterDistribution,
    hourlyDistribution,
    dayWiseDistribution,
    staffSalesContribution,
  };

  // Build all 12 BI charts
  const dailyAggMap = new Map<
    string,
    { customers: number; completed: number; revenue: number; salesCount: number; waits: number[] }
  >();
  for (const r of filtered) {
    const cur = dailyAggMap.get(r.date) ?? {
      customers: 0,
      completed: 0,
      revenue: 0,
      salesCount: 0,
      waits: [],
    };
    cur.customers += 1;
    if (isCompletedInteraction(r)) cur.completed += 1;
    if (r.purchaseStatus === 'PURCHASED') {
      cur.salesCount += 1;
      cur.revenue += r.purchaseAmount ?? 0;
    }
    if (r.waitingDurationSeconds !== null && r.waitingDurationSeconds >= 0) {
      cur.waits.push(r.waitingDurationSeconds);
    }
    dailyAggMap.set(r.date, cur);
  }

  const sortedDates = Array.from(dailyAggMap.keys()).sort((a, b) => a.localeCompare(b));
  const shortDateLabel = (d: string) => {
    const [, m, day] = d.split('-');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${Number(day)} ${months[Number(m) - 1]}`;
  };

  const dayHourHeatmap: AnalyticsChartsPayload['dayHourHeatmap'] = [];
  for (const dow of [1, 2, 3, 4, 5, 6, 0]) {
    for (let h = 9; h <= 20; h += 1) {
      dayHourHeatmap.push({
        day: DAY_NAMES[dow] ?? 'Day',
        hour: h,
        hourLabel: formatHourShort(h),
        count: dayHourCounts.get(`${dow}-${h}`) ?? 0,
      });
    }
  }

  const followUpRecords = filtered.filter((r) => r.followUpRequired);
  const followUpCompletedCount = followUpRecords.filter((r) => r.followUpCompleted).length;
  const followUpPendingCount = followUpRecords.filter((r) => !r.followUpCompleted).length;
  const followUpVisitPurchases = filtered.filter(
    (r) => r.visitPurpose === 'Follow-up Visit' && r.purchaseStatus === 'PURCHASED',
  ).length;

  const charts: AnalyticsChartsPayload = {
    customerTraffic: sortedDates.map((d) => {
      const v = dailyAggMap.get(d)!;
      return { date: d, label: shortDateLabel(d), customers: v.customers, completed: v.completed };
    }),
    hourlyDistribution: hourlyDistribution.map((h) => ({
      hour: h.hour,
      label: h.label,
      customers: h.arrivals,
      sales: h.sales,
    })),
    staffComparison: staffPerformance.map((sp) => ({
      staffName: sp.staffName,
      customers: sp.totalCustomersHandled,
      sales: sp.successfulSalesCount,
      conversionRate: sp.salesConversionPercent ?? 0,
      avgServiceMinutes:
        sp.averageServiceDurationSeconds !== null
          ? round1(sp.averageServiceDurationSeconds / 60)
          : 0,
    })),
    salesConversion: [
      { name: 'Purchased', value: allSuccessfulSales.length },
      { name: 'Lost Opportunity', value: lostSales.length },
      {
        name: 'Non-Sales Service',
        value: Math.max(0, completedRecords.length - allEligibleSales.length),
      },
    ].filter((d) => d.value > 0),
    visitPurpose: sortedPurposes.slice(0, 8).map(([name, value]) => ({ name, value })),
    dailySalesRevenue: sortedDates.map((d) => {
      const v = dailyAggMap.get(d)!;
      return { date: d, label: shortDateLabel(d), revenue: v.revenue, salesCount: v.salesCount };
    }),
    averageWaitingTime: sortedDates.map((d) => {
      const v = dailyAggMap.get(d)!;
      const avgSec = safeAvg(v.waits);
      return {
        date: d,
        label: shortDateLabel(d),
        avgWaitMinutes: avgSec !== null ? round1(avgSec / 60) : 0,
      };
    }),
    staffUtilization: staffPerformance.map((sp) => ({
      staffName: sp.staffName,
      utilizationPercent: sp.staffUtilizationPercent ?? 0,
    })),
    counterPerformance: counterDistribution.map((c) => ({
      counterLabel: c.counterLabel,
      customers: c.completed,
      sales: c.sales,
      avgServiceMinutes:
        c.avgServiceSeconds !== null ? round1(c.avgServiceSeconds / 60) : 0,
    })),
    unsuccessfulSaleReasons: sortedLostReasons.map(([reason, count]) => ({ reason, count })),
    dayHourHeatmap,
    followUpFunnel: [
      { stage: 'Follow-ups Flagged', count: followUpRecords.length },
      { stage: 'Pending Follow-up', count: followUpPendingCount },
      { stage: 'Follow-ups Completed', count: followUpCompletedCount },
      { stage: 'Follow-up Purchases', count: followUpVisitPurchases },
    ],
  };

  // Dynamic Business Insights (Phase 12) — 100% derived from calculated data
  const insights = generateDynamicInsights({
    filtered,
    allInteractions: scopedAll,
    dateRange,
    todayStr,
    customerAnalytics,
    staffPerformance,
    businessAnalytics,
    hourlyDistribution,
    sortedLostReasons,
  });

  return {
    isDemoData: true,
    generatedAt: nowDate.toISOString(),
    dateRange,
    totalMatchingRecords: filtered.length,
    customerAnalytics,
    staffPerformance,
    businessAnalytics,
    charts,
    insights,
  };
}

function generateDynamicInsights(ctx: {
  filtered: CustomerInteractionRecord[];
  allInteractions: CustomerInteractionRecord[];
  dateRange: ResolvedDateRange;
  todayStr: string;
  customerAnalytics: CustomerAnalyticsSummary;
  staffPerformance: StaffPerformanceMetrics[];
  businessAnalytics: BusinessAnalyticsSummary;
  hourlyDistribution: BusinessAnalyticsSummary['hourlyDistribution'];
  sortedLostReasons: Array<[string, number]>;
}): BusinessInsight[] {
  const insights: BusinessInsight[] = [];
  const {
    filtered,
    allInteractions,
    dateRange,
    todayStr,
    customerAnalytics,
    businessAnalytics,
    hourlyDistribution,
    sortedLostReasons,
  } = ctx;

  if (filtered.length === 0) {
    return [
      {
        id: 'no-data',
        category: 'traffic',
        severity: 'info',
        title: 'No matching interactions in selected filter',
        description:
          'Adjust the date range or clear active filters to inspect customer traffic, sales conversion, and staff efficiency insights.',
        supportingMetric: '0 records',
        comparisonPeriod: dateRange.label,
      },
    ];
  }

  // 1. Peak hours traffic observation
  const sortedHours = [...hourlyDistribution].sort((a, b) => b.arrivals - a.arrivals);
  if (sortedHours[0] && sortedHours[0].arrivals > 0) {
    const top1 = sortedHours[0];
    const top2 = sortedHours[1];
    const peakCount = top1.arrivals + (top2?.arrivals ?? 0);
    const share = Math.round((peakCount / filtered.length) * 100);
    const avgWaitTop =
      top1.avgWaitSeconds !== null ? `${Math.round(top1.avgWaitSeconds / 60)}m ${top1.avgWaitSeconds % 60}s` : 'N/A';
    insights.push({
      id: 'peak-traffic-window',
      category: 'traffic',
      severity: 'info',
      title: `Peak customer arrivals occur around ${formatHourRange(top1.hour)}`,
      description: `Top 2 busiest hours account for ${share}% of customer visits (${peakCount} of ${filtered.length}) with average waiting time of ${avgWaitTop} during peak hour. Additional counter coverage during peak hours can reduce queues.`,
      supportingMetric: `${top1.arrivals} visits in peak hour (${share}% top-2 share)`,
      comparisonPeriod: dateRange.label,
    });
  }

  // 2. Waiting time week-over-week comparison
  const last7Start = addDaysToDateStr(todayStr, -6);
  const prev7Start = addDaysToDateStr(todayStr, -13);
  const prev7End = addDaysToDateStr(todayStr, -7);
  const last7Waits = allInteractions
    .filter((r) => r.date >= last7Start && r.date <= todayStr && r.waitingDurationSeconds !== null)
    .map((r) => r.waitingDurationSeconds!);
  const prev7Waits = allInteractions
    .filter((r) => r.date >= prev7Start && r.date <= prev7End && r.waitingDurationSeconds !== null)
    .map((r) => r.waitingDurationSeconds!);

  const avgWaitLast7 = safeAvg(last7Waits);
  const avgWaitPrev7 = safeAvg(prev7Waits);
  if (avgWaitLast7 !== null && avgWaitPrev7 !== null && avgWaitPrev7 > 0) {
    const pctDiff = Math.round(((avgWaitLast7 - avgWaitPrev7) / avgWaitPrev7) * 100);
    if (Math.abs(pctDiff) >= 3) {
      const increased = pctDiff > 0;
      insights.push({
        id: 'waiting-time-trend',
        category: 'waiting',
        severity: increased ? 'warning' : 'positive',
        title: increased
          ? `Average waiting time increased by ${pctDiff}% compared with last week`
          : `Average waiting time improved by ${Math.abs(pctDiff)}% compared with last week`,
        description: `Last 7 days average wait is ${Math.floor(avgWaitLast7 / 60)}m ${avgWaitLast7 % 60}s versus ${Math.floor(avgWaitPrev7 / 60)}m ${avgWaitPrev7 % 60}s in the prior 7-day period.`,
        supportingMetric: `${Math.floor(avgWaitLast7 / 60)}m ${avgWaitLast7 % 60}s vs ${Math.floor(avgWaitPrev7 / 60)}m ${avgWaitPrev7 % 60}s`,
        comparisonPeriod: `${last7Start}–${todayStr} vs ${prev7Start}–${prev7End}`,
      });
    }
  }

  // 3. Counter workload comparison
  if (businessAnalytics.counterDistribution.length >= 2) {
    const sortedCounters = [...businessAnalytics.counterDistribution].sort(
      (a, b) => b.customers - a.customers,
    );
    const leader = sortedCounters[0];
    const totalCounterCust = sortedCounters.reduce((s, c) => s + c.customers, 0);
    if (leader && totalCounterCust > 0) {
      const share = Math.round((leader.customers / totalCounterCust) * 100);
      insights.push({
        id: 'counter-workload',
        category: 'counter',
        severity: 'info',
        title: `${leader.counterLabel} handled the largest customer volume`,
        description: `${leader.counterLabel} processed ${leader.customers} customer visits (${share}% of counter traffic) and generated ₹${leader.revenue.toLocaleString('en-IN')} in recorded sales.`,
        supportingMetric: `${leader.customers} visits (${share}% share)`,
        comparisonPeriod: dateRange.label,
      });
    }
  }

  // 4. Top unsuccessful sale reason
  const topLostEntry = sortedLostReasons[0];
  if (topLostEntry && businessAnalytics.lostSalesOpportunities > 0) {
    const [topReason, topCount] = topLostEntry;
    const pct = Math.round((topCount / businessAnalytics.lostSalesOpportunities) * 100);
    insights.push({
      id: 'top-lost-reason',
      category: 'sales',
      severity: 'warning',
      title: `"${topReason}" is the leading unsuccessful sale reason`,
      description: `${topCount} of ${businessAnalytics.lostSalesOpportunities} lost sales opportunities (${pct}%) cited ${topReason}. Addressing stock availability and pricing flexibility can directly lift conversion.`,
      supportingMetric: `${topCount} lost opportunities (${pct}%)`,
      comparisonPeriod: dateRange.label,
    });
  }

  // 5. Overdue follow-ups alert
  const overdueFollowUps = filtered.filter(
    (r) => r.followUpRequired && !r.followUpCompleted && r.followUpDate && r.followUpDate < todayStr,
  );
  const pendingFollowUps = filtered.filter((r) => r.followUpRequired && !r.followUpCompleted);
  if (overdueFollowUps.length > 0) {
    insights.push({
      id: 'overdue-followups',
      category: 'follow_up',
      severity: 'warning',
      title: `${overdueFollowUps.length} customer follow-ups are overdue`,
      description: `Out of ${pendingFollowUps.length} pending follow-ups in the selected period, ${overdueFollowUps.length} have passed their scheduled follow-up date and need immediate staff outreach.`,
      supportingMetric: `${overdueFollowUps.length} overdue · ${pendingFollowUps.length} total pending`,
      comparisonPeriod: dateRange.label,
    });
  }

  // 6. Weekend vs weekday demand
  const weekendDates = new Set<string>();
  const weekdayDates = new Set<string>();
  let weekendVisits = 0;
  let weekdayVisits = 0;
  for (const r of filtered) {
    const dow = getDayOfWeek(r.date);
    if (dow === 0 || dow === 6) {
      weekendDates.add(r.date);
      weekendVisits += 1;
    } else {
      weekdayDates.add(r.date);
      weekdayVisits += 1;
    }
  }
  if (weekendDates.size > 0 && weekdayDates.size > 0) {
    const avgWeekend = weekendVisits / weekendDates.size;
    const avgWeekday = weekdayVisits / weekdayDates.size;
    if (avgWeekend > avgWeekday * 1.1) {
      const lift = Math.round(((avgWeekend - avgWeekday) / avgWeekday) * 100);
      insights.push({
        id: 'weekend-demand',
        category: 'traffic',
        severity: 'positive',
        title: `Weekend customer demand is ${lift}% higher than weekdays`,
        description: `Weekends average ${round1(avgWeekend)} customers/day compared with ${round1(avgWeekday)} customers/day on weekdays. Prioritize full counter staffing on Saturdays and Sundays.`,
        supportingMetric: `${round1(avgWeekend)}/day vs ${round1(avgWeekday)}/day`,
        comparisonPeriod: dateRange.label,
      });
    }
  }

  // 7. Sales conversion rate summary
  if (businessAnalytics.salesConversionRate !== null) {
    insights.push({
      id: 'conversion-summary',
      category: 'sales',
      severity: businessAnalytics.salesConversionRate >= 55 ? 'positive' : 'info',
      title: `Sales conversion stands at ${businessAnalytics.salesConversionRate}% across eligible opportunities`,
      description: `${businessAnalytics.successfulSalesCount} purchases converted out of ${businessAnalytics.eligibleSalesOpportunities} eligible sales opportunities (excluding non-sales complaints, returns, and service visits), generating ₹${businessAnalytics.totalRecordedSalesRevenue.toLocaleString('en-IN')}.`,
      supportingMetric: `${businessAnalytics.salesConversionRate}% (${businessAnalytics.successfulSalesCount}/${businessAnalytics.eligibleSalesOpportunities})`,
      comparisonPeriod: dateRange.label,
    });
  }

  // 8. Abandonment rate check
  if (customerAnalytics.customerAbandonmentRate !== null && customerAnalytics.customerAbandonmentRate >= 3) {
    insights.push({
      id: 'abandonment-watch',
      category: 'waiting',
      severity: 'warning',
      title: `Customer abandonment rate is ${customerAnalytics.customerAbandonmentRate}%`,
      description: `Customers leaving before service are concentrated during busy rush windows. Faster triage of quick enquiries can recover walk-out traffic.`,
      supportingMetric: `${customerAnalytics.customerAbandonmentRate}% of registered arrivals`,
      comparisonPeriod: dateRange.label,
    });
  }

  return insights;
}
