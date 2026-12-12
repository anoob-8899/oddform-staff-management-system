import ExcelJS from 'exceljs';
import type {
  AnalyticsDashboardResponse,
  AnalyticsFilterParams,
  CustomerInteractionRecord,
  DemoUser,
  ExcelExportType,
  StaffDailyActivityRecord,
} from '@oddform/types';
import { formatISTDate } from './demoSeedGenerator.js';
import { isCompletedInteraction, isEligibleSalesOpportunity } from './demoAnalytics.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Protects against CSV/Excel formula injection (OWASP) */
export function sanitizeExcelCell(value: string | null | undefined): string {
  if (!value) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/** Converts an ISO timestamp to an Excel Date shifted so Excel displays IST wall-clock time */
function toExcelISTDate(iso: string | null): Date | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return null;
  return new Date(ms + IST_OFFSET_MS);
}

/** Converts YYYY-MM-DD to a Date object representing that calendar date */
function toExcelDateOnly(dateStr: string | null): Date | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const parts = dateStr.split('-').map(Number);
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  return new Date(Date.UTC(y, m - 1, d));
}

/** Converts seconds to Excel native duration fraction-of-day (formatted as [h]:mm:ss) */
function toExcelDuration(seconds: number | null): number | string {
  if (seconds === null || seconds < 0) return 'N/A';
  return seconds / 86400;
}

function formatISTDateTimeLabel(date: Date): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function describeAppliedFilters(filters: AnalyticsFilterParams, dateRangeLabel: string): string {
  const parts: string[] = [`Period: ${dateRangeLabel}`];
  if (filters.staffId && filters.staffId !== 'all') parts.push(`Staff: ${filters.staffId}`);
  if (filters.counterId && filters.counterId !== 'all') parts.push(`Counter: ${filters.counterId}`);
  if (filters.visitPurpose && filters.visitPurpose !== 'all') parts.push(`Purpose: ${filters.visitPurpose}`);
  if (filters.serviceOutcome && filters.serviceOutcome !== 'all') parts.push(`Outcome: ${filters.serviceOutcome}`);
  if (filters.purchaseStatus && filters.purchaseStatus !== 'all') parts.push(`Purchase: ${filters.purchaseStatus}`);
  if (filters.followUpStatus && filters.followUpStatus !== 'all') parts.push(`Follow-up: ${filters.followUpStatus}`);
  if (filters.status && filters.status !== 'all') parts.push(`Status: ${filters.status}`);
  if (filters.search?.trim()) parts.push(`Search: "${sanitizeExcelCell(filters.search.trim())}"`);
  return parts.join(' | ');
}

const BRAND_HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF202329' },
};

const BRAND_ACCENT_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF2989F8' },
};

const SUBHEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE8E9ED' },
};

const ZEBRA_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF5F6F8' },
};

const TOTAL_ROW_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFDCDDE1' },
};

const DEMO_BANNER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFF4E5' },
};

const STATUS_FILLS: Record<string, { bg: string; fg: string }> = {
  COMPLETED: { bg: 'FFE6F4EA', fg: 'FF1F7A4C' },
  ATTENDING: { bg: 'FFE8F0FE', fg: 'FF1A56DB' },
  WAITING: { bg: 'FFFFF3E0', fg: 'FFB45309' },
  FOLLOW_UP_REQUIRED: { bg: 'FFFEF9C3', fg: 'FF854D0E' },
  CANCELLED: { bg: 'FFFEE2E2', fg: 'FFB42318' },
  CUSTOMER_LEFT: { bg: 'FFFEE2E2', fg: 'FFB42318' },
};

function addBrandedSheetHeader(
  ws: ExcelJS.Worksheet,
  title: string,
  colCount: number,
  generatedAt: Date,
  filterSummary: string,
): number {
  const lastCol = Math.max(colCount, 4);

  // Row 1: Brand Title
  ws.mergeCells(1, 1, 1, lastCol);
  const r1 = ws.getCell(1, 1);
  r1.value = `ODDFORM STAFF MANAGEMENT SYSTEM — ${title.toUpperCase()}`;
  r1.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  r1.fill = BRAND_HEADER_FILL;
  r1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 28;

  // Row 2: Subtitle + Metadata
  ws.mergeCells(2, 1, 2, lastCol);
  const r2 = ws.getCell(2, 1);
  r2.value = `Generated: ${formatISTDateTimeLabel(generatedAt)} IST  |  ${filterSummary}`;
  r2.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF202329' } };
  r2.fill = SUBHEADER_FILL;
  r2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 20;

  // Row 3: Demo Watermark Banner
  ws.mergeCells(3, 1, 3, lastCol);
  const r3 = ws.getCell(3, 1);
  r3.value =
    'DEMONSTRATION DATA REPORT — Generated from isolated Oddform demonstration environment (Asia/Kolkata IST)';
  r3.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF9A6700' } };
  r3.fill = DEMO_BANNER_FILL;
  r3.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(3).height = 18;

  // Row 4: Blank spacer
  ws.getRow(4).height = 8;

  return 5; // Header row starts at row 5
}

function styleTableHeaderRow(ws: ExcelJS.Worksheet, rowIndex: number, headers: string[]): void {
  const row = ws.getRow(rowIndex);
  headers.forEach((h, idx) => {
    const cell = row.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = BRAND_ACCENT_FILL;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF202329' } },
      bottom: { style: 'medium', color: { argb: 'FF202329' } },
      left: { style: 'thin', color: { argb: 'FFFFFFFF' } },
      right: { style: 'thin', color: { argb: 'FFFFFFFF' } },
    };
  });
  row.height = 24;
  ws.views = [{ state: 'frozen', ySplit: rowIndex }];
  ws.autoFilter = {
    from: { row: rowIndex, column: 1 },
    to: { row: rowIndex, column: headers.length },
  };
}

function applyZebraAndBorders(ws: ExcelJS.Worksheet, rowIndex: number, colCount: number, isEven: boolean): void {
  const row = ws.getRow(rowIndex);
  row.height = 20;
  for (let c = 1; c <= colCount; c += 1) {
    const cell = row.getCell(c);
    if (isEven) {
      cell.fill = ZEBRA_FILL;
    }
    cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF101214' } };
    cell.border = {
      bottom: { style: 'hair', color: { argb: 'FFC7C9CD' } },
      left: { style: 'hair', color: { argb: 'FFE1E2E6' } },
      right: { style: 'hair', color: { argb: 'FFE1E2E6' } },
    };
    cell.alignment = { vertical: 'middle', ...(cell.alignment ?? {}) };
  }
}

function styleTotalsRow(ws: ExcelJS.Worksheet, rowIndex: number, colCount: number): void {
  const row = ws.getRow(rowIndex);
  row.height = 22;
  for (let c = 1; c <= colCount; c += 1) {
    const cell = row.getCell(c);
    cell.fill = TOTAL_ROW_FILL;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF101214' } };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF202329' } },
      bottom: { style: 'double', color: { argb: 'FF202329' } },
    };
  }
}

export interface BuildExcelExportInput {
  exportType: ExcelExportType;
  user: DemoUser;
  filters: AnalyticsFilterParams;
  records: CustomerInteractionRecord[];
  activities: StaffDailyActivityRecord[];
  analytics: AnalyticsDashboardResponse;
  generatedAt?: Date;
}

export interface BuildExcelExportResult {
  buffer: Buffer;
  filename: string;
  sheetNames: string[];
  recordCount: number;
}

export async function buildExcelWorkbook(
  input: BuildExcelExportInput,
): Promise<BuildExcelExportResult> {
  const generatedAt = input.generatedAt ?? new Date();
  const todayStr = formatISTDate(generatedAt);
  const filterSummary = describeAppliedFilters(input.filters, input.analytics.dateRange.label);
  const isStaffUser = input.user.role === 'STAFF';

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Oddform Staff Management System';
  workbook.created = generatedAt;
  workbook.modified = generatedAt;

  // Sheet 1: Executive Summary
  buildExecutiveSummarySheet(workbook, input, generatedAt, filterSummary, isStaffUser);

  // Sheet 2: Customer Activity
  buildCustomerActivitySheet(workbook, input.records, generatedAt, filterSummary);

  // For Admin/Manager: include all 10 business worksheets on complete/business reports (and relevant sheets on others)
  const includeFullSuite = !isStaffUser;
  if (includeFullSuite) {
    buildStaffPerformanceSheet(workbook, input.analytics, generatedAt, filterSummary);
    buildDailyReportSheet(workbook, input.records, generatedAt, filterSummary);
    buildHourlyAnalysisSheet(workbook, input.analytics, generatedAt, filterSummary);
    buildSalesReportSheet(workbook, input.records, generatedAt, filterSummary);
    buildLostOpportunitiesSheet(workbook, input.records, generatedAt, filterSummary);
    buildFollowUpReportSheet(workbook, input.records, generatedAt, filterSummary, todayStr);
    buildCounterPerformanceSheet(workbook, input.analytics, generatedAt, filterSummary);
    buildStaffActivitySheet(workbook, input.activities, generatedAt, filterSummary);
  } else {
    // Staff personal export: include only their own follow-up sheet & personal activity
    buildFollowUpReportSheet(workbook, input.records, generatedAt, filterSummary, todayStr);
    buildStaffActivitySheet(workbook, input.activities, generatedAt, filterSummary);
  }

  let filename = `Oddform_Customer_Report_${todayStr}.xlsx`;
  if (input.exportType === 'complete') {
    filename = `Oddform_Business_Report_${todayStr}.xlsx`;
  } else if (input.exportType === 'staff') {
    filename = `Oddform_Staff_Performance_${todayStr}.xlsx`;
  }

  const rawArrayBuffer = await workbook.xlsx.writeBuffer();
  const buffer = Buffer.from(rawArrayBuffer);

  return {
    buffer,
    filename,
    sheetNames: workbook.worksheets.map((w) => w.name),
    recordCount: input.records.length,
  };
}

function buildExecutiveSummarySheet(
  wb: ExcelJS.Workbook,
  input: BuildExcelExportInput,
  generatedAt: Date,
  filterSummary: string,
  isStaffUser: boolean,
): void {
  const ws = wb.addWorksheet('Executive Summary');
  const startRow = addBrandedSheetHeader(
    ws,
    isStaffUser ? 'Personal Performance Summary' : 'Executive Summary',
    4,
    generatedAt,
    filterSummary,
  );

  const ca = input.analytics.customerAnalytics;
  const ba = input.analytics.businessAnalytics;
  const avgUtilValues = input.analytics.staffPerformance
    .map((s) => s.staffUtilizationPercent)
    .filter((v): v is number => v !== null);
  const avgUtil =
    avgUtilValues.length > 0
      ? avgUtilValues.reduce((a, b) => a + b, 0) / avgUtilValues.length
      : null;
  const pendingFollowUps = input.analytics.staffPerformance.reduce(
    (sum, s) => sum + s.pendingFollowUps,
    0,
  );

  styleTableHeaderRow(ws, startRow, ['Metric', 'Value', 'Category', 'Notes']);

  const kpiRows: Array<{
    metric: string;
    value: string | number;
    numFmt?: string;
    category: string;
    notes: string;
  }> = [
    {
      metric: 'Business Name',
      value: 'Oddform Retail & Customer Operations (Demo)',
      category: 'Report Info',
      notes: `Exported by ${sanitizeExcelCell(input.user.name)} (${input.user.role})`,
    },
    {
      metric: 'Selected Reporting Period',
      value: input.analytics.dateRange.label,
      category: 'Report Info',
      notes: `${input.analytics.totalMatchingRecords} matching records`,
    },
    {
      metric: 'Total Customers Attended',
      value: ca.totalCustomersAttended,
      numFmt: '#,##0',
      category: 'Customer Volume',
      notes: `${ca.completedSessions} completed, ${ca.customersCurrentlyAttending} attending, ${ca.customersCurrentlyWaiting} waiting`,
    },
    {
      metric: 'Average Customer Waiting Time',
      value: toExcelDuration(ca.averageWaitingTimeSeconds),
      numFmt: '[h]:mm:ss',
      category: 'Service Speed',
      notes: 'Calculated from Arrival Time to Service Start Time',
    },
    {
      metric: 'Average Customer Service Time',
      value: toExcelDuration(ca.averageServiceTimeSeconds),
      numFmt: '[h]:mm:ss',
      category: 'Service Speed',
      notes: 'Completed sessions only',
    },
    {
      metric: 'Average Total Visit Time',
      value: toExcelDuration(ca.averageTotalVisitTimeSeconds),
      numFmt: '[h]:mm:ss',
      category: 'Service Speed',
      notes: 'Arrival to completion',
    },
    {
      metric: 'Customer Abandonment Rate',
      value: ca.customerAbandonmentRate !== null ? ca.customerAbandonmentRate / 100 : 'N/A',
      numFmt: '0.0%',
      category: 'Customer Volume',
      notes: 'Customers who left before service / registered arrivals',
    },
    {
      metric: 'Total Recorded Sales Revenue',
      value: ba.totalRecordedSalesRevenue,
      numFmt: '₹#,##0',
      category: 'Sales & Revenue',
      notes: `${ba.successfulSalesCount} successful sales`,
    },
    {
      metric: 'Sales Conversion Rate',
      value: ba.salesConversionRate !== null ? ba.salesConversionRate / 100 : 'N/A',
      numFmt: '0.0%',
      category: 'Sales & Revenue',
      notes: `${ba.successfulSalesCount} / ${ba.eligibleSalesOpportunities} eligible sales opportunities`,
    },
    {
      metric: 'Peak Business Hours',
      value: ca.peakArrivalHour ?? 'N/A',
      category: 'Traffic Pattern',
      notes: `Busiest day: ${ca.busiestWorkingDay ?? 'N/A'}`,
    },
    {
      metric: 'Average Staff Utilization',
      value: avgUtil !== null ? avgUtil / 100 : 'N/A',
      numFmt: '0.0%',
      category: 'Staff Efficiency',
      notes: 'Handling time / working hours excluding breaks',
    },
    {
      metric: 'Pending Follow-ups',
      value: pendingFollowUps,
      numFmt: '#,##0',
      category: 'Follow-ups',
      notes: `Top lost reason: ${ba.mostCommonUnsuccessfulReason ?? 'N/A'}`,
    },
  ];

  let rIdx = startRow + 1;
  kpiRows.forEach((item, idx) => {
    const row = ws.getRow(rIdx);
    row.getCell(1).value = item.metric;
    row.getCell(2).value = item.value;
    if (item.numFmt && typeof item.value === 'number') {
      row.getCell(2).numFmt = item.numFmt;
    }
    row.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(3).value = item.category;
    row.getCell(4).value = item.notes;
    applyZebraAndBorders(ws, rIdx, 4, idx % 2 === 1);
    rIdx += 1;
  });

  // Key Business Insights Section
  rIdx += 1;
  ws.mergeCells(rIdx, 1, rIdx, 4);
  const insHeader = ws.getCell(rIdx, 1);
  insHeader.value = 'KEY BUSINESS INSIGHTS (DYNAMICALLY CALCULATED)';
  insHeader.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  insHeader.fill = BRAND_HEADER_FILL;
  insHeader.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(rIdx).height = 22;
  rIdx += 1;

  input.analytics.insights.forEach((ins, idx) => {
    const row = ws.getRow(rIdx);
    row.getCell(1).value = sanitizeExcelCell(ins.title);
    row.getCell(2).value = sanitizeExcelCell(ins.supportingMetric);
    row.getCell(3).value = sanitizeExcelCell(ins.comparisonPeriod);
    row.getCell(4).value = sanitizeExcelCell(ins.description);
    applyZebraAndBorders(ws, rIdx, 4, idx % 2 === 1);
    row.getCell(4).alignment = { wrapText: true, vertical: 'middle' };
    row.height = 30;
    rIdx += 1;
  });

  ws.columns = [
    { width: 34 },
    { width: 28 },
    { width: 24 },
    { width: 58 },
  ];
}

function buildCustomerActivitySheet(
  wb: ExcelJS.Workbook,
  records: CustomerInteractionRecord[],
  generatedAt: Date,
  filterSummary: string,
): void {
  const ws = wb.addWorksheet('Customer Activity');
  const headers = [
    'Visit ID',
    'Date',
    'Token #',
    'Staff Name',
    'Counter',
    'Arrival Time',
    'Start Time',
    'End Time',
    'Waiting Time',
    'Service Time',
    'Total Time',
    'Visit Purpose',
    'Outcome',
    'Purchase Status',
    'Purchase Amount (₹)',
    'Lost Sale Reason',
    'Follow-up',
    'Follow-up Date',
    'Status',
    'Remarks',
  ];
  const headerRow = addBrandedSheetHeader(ws, 'Customer Activity Log', headers.length, generatedAt, filterSummary);
  styleTableHeaderRow(ws, headerRow, headers);

  let rIdx = headerRow + 1;
  let totalRevenue = 0;
  let totalWaitSec = 0;
  let waitCount = 0;
  let totalServiceSec = 0;
  let serviceCount = 0;

  records.forEach((rec, idx) => {
    const row = ws.getRow(rIdx);
    row.getCell(1).value = sanitizeExcelCell(rec.visitId);
    row.getCell(2).value = toExcelDateOnly(rec.date);
    row.getCell(2).numFmt = 'yyyy-mm-dd';
    row.getCell(3).value = sanitizeExcelCell(rec.tokenNumber);
    row.getCell(4).value = sanitizeExcelCell(rec.staffName);
    row.getCell(5).value = sanitizeExcelCell(rec.counterLabel);

    const arrD = toExcelISTDate(rec.arrivalTime);
    row.getCell(6).value = arrD ?? 'N/A';
    if (arrD) row.getCell(6).numFmt = 'hh:mm:ss AM/PM';

    const stD = toExcelISTDate(rec.serviceStartTime);
    row.getCell(7).value = stD ?? 'N/A';
    if (stD) row.getCell(7).numFmt = 'hh:mm:ss AM/PM';

    const enD = toExcelISTDate(rec.serviceEndTime);
    row.getCell(8).value = enD ?? 'N/A';
    if (enD) row.getCell(8).numFmt = 'hh:mm:ss AM/PM';

    const wDur = toExcelDuration(rec.waitingDurationSeconds);
    row.getCell(9).value = wDur;
    if (typeof wDur === 'number') {
      row.getCell(9).numFmt = '[h]:mm:ss';
      totalWaitSec += rec.waitingDurationSeconds!;
      waitCount += 1;
    }

    const sDur = toExcelDuration(rec.serviceDurationSeconds);
    row.getCell(10).value = sDur;
    if (typeof sDur === 'number') {
      row.getCell(10).numFmt = '[h]:mm:ss';
      totalServiceSec += rec.serviceDurationSeconds!;
      serviceCount += 1;
    }

    const tDur = toExcelDuration(rec.totalVisitDurationSeconds);
    row.getCell(11).value = tDur;
    if (typeof tDur === 'number') row.getCell(11).numFmt = '[h]:mm:ss';

    row.getCell(12).value = sanitizeExcelCell(rec.visitPurpose);
    row.getCell(13).value = sanitizeExcelCell(rec.serviceOutcome ?? 'In Progress');
    row.getCell(14).value = rec.purchaseStatus.replace(/_/g, ' ');
    row.getCell(15).value = rec.purchaseAmount !== null ? rec.purchaseAmount : '';
    if (rec.purchaseAmount !== null) {
      row.getCell(15).numFmt = '₹#,##0';
      totalRevenue += rec.purchaseAmount;
    }
    row.getCell(16).value = sanitizeExcelCell(rec.unsuccessfulSaleReason ?? '');
    row.getCell(17).value = rec.followUpRequired
      ? rec.followUpCompleted
        ? 'Completed'
        : 'Pending'
      : 'No';
    const fuD = toExcelDateOnly(rec.followUpDate);
    row.getCell(18).value = fuD ?? '';
    if (fuD) row.getCell(18).numFmt = 'yyyy-mm-dd';

    row.getCell(19).value = rec.status.replace(/_/g, ' ');
    row.getCell(20).value = sanitizeExcelCell(rec.remarks);

    applyZebraAndBorders(ws, rIdx, headers.length, idx % 2 === 1);

    const statusStyle = STATUS_FILLS[rec.status];
    if (statusStyle) {
      row.getCell(19).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: statusStyle.bg },
      };
      row.getCell(19).font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: statusStyle.fg },
      };
    }
    rIdx += 1;
  });

  // Totals / Averages Summary Row
  const totRow = ws.getRow(rIdx);
  totRow.getCell(1).value = `TOTAL (${records.length} records)`;
  totRow.getCell(9).value = waitCount > 0 ? toExcelDuration(Math.round(totalWaitSec / waitCount)) : 'N/A';
  if (waitCount > 0) totRow.getCell(9).numFmt = '[h]:mm:ss';
  totRow.getCell(10).value =
    serviceCount > 0 ? toExcelDuration(Math.round(totalServiceSec / serviceCount)) : 'N/A';
  if (serviceCount > 0) totRow.getCell(10).numFmt = '[h]:mm:ss';
  totRow.getCell(15).value = totalRevenue;
  totRow.getCell(15).numFmt = '₹#,##0';
  styleTotalsRow(ws, rIdx, headers.length);

  ws.columns = [
    { width: 20 },
    { width: 13 },
    { width: 10 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 22 },
    { width: 20 },
    { width: 16 },
    { width: 18 },
    { width: 24 },
    { width: 12 },
    { width: 14 },
    { width: 18 },
    { width: 38 },
  ];
}

function buildStaffPerformanceSheet(
  wb: ExcelJS.Workbook,
  analytics: AnalyticsDashboardResponse,
  generatedAt: Date,
  filterSummary: string,
): void {
  const ws = wb.addWorksheet('Staff Performance');
  const headers = [
    'Staff Name',
    'Counter',
    'Customers Handled',
    'Avg Service Time',
    'Avg Waiting Time',
    'Customers / Working Hr',
    'Customers / Active Hr',
    'Handling Time',
    'Available Time',
    'Break Time',
    'Staff Utilization',
    'Successful Sales',
    'Conversion Rate',
    'Sales Revenue (₹)',
    'Avg Transaction (₹)',
    'Pending Follow-ups',
  ];
  const headerRow = addBrandedSheetHeader(ws, 'Staff Performance Comparison', headers.length, generatedAt, filterSummary);
  styleTableHeaderRow(ws, headerRow, headers);

  let rIdx = headerRow + 1;
  analytics.staffPerformance.forEach((sp, idx) => {
    const row = ws.getRow(rIdx);
    row.getCell(1).value = sanitizeExcelCell(sp.staffName);
    row.getCell(2).value = sanitizeExcelCell(sp.counterLabel);
    row.getCell(3).value = sp.totalCustomersHandled;
    row.getCell(3).numFmt = '#,##0';
    row.getCell(4).value = toExcelDuration(sp.averageServiceDurationSeconds);
    if (sp.averageServiceDurationSeconds !== null) row.getCell(4).numFmt = '[h]:mm:ss';
    row.getCell(5).value = toExcelDuration(sp.averageWaitingDurationSeconds);
    if (sp.averageWaitingDurationSeconds !== null) row.getCell(5).numFmt = '[h]:mm:ss';
    row.getCell(6).value = sp.customersPerWorkingHour ?? 'N/A';
    row.getCell(7).value = sp.customersPerActiveHour ?? 'N/A';
    row.getCell(8).value = toExcelDuration(sp.totalHandlingSeconds);
    row.getCell(8).numFmt = '[h]:mm:ss';
    row.getCell(9).value = toExcelDuration(sp.totalAvailableSeconds);
    row.getCell(9).numFmt = '[h]:mm:ss';
    row.getCell(10).value = toExcelDuration(sp.totalBreakSeconds);
    row.getCell(10).numFmt = '[h]:mm:ss';
    row.getCell(11).value =
      sp.staffUtilizationPercent !== null ? sp.staffUtilizationPercent / 100 : 'N/A';
    if (sp.staffUtilizationPercent !== null) row.getCell(11).numFmt = '0.0%';
    row.getCell(12).value = sp.successfulSalesCount;
    row.getCell(12).numFmt = '#,##0';
    row.getCell(13).value =
      sp.salesConversionPercent !== null ? sp.salesConversionPercent / 100 : 'N/A';
    if (sp.salesConversionPercent !== null) row.getCell(13).numFmt = '0.0%';
    row.getCell(14).value = sp.totalSalesAmount;
    row.getCell(14).numFmt = '₹#,##0';
    row.getCell(15).value = sp.averageTransactionValue ?? 'N/A';
    if (sp.averageTransactionValue !== null) row.getCell(15).numFmt = '₹#,##0';
    row.getCell(16).value = sp.pendingFollowUps;
    row.getCell(16).numFmt = '#,##0';

    applyZebraAndBorders(ws, rIdx, headers.length, idx % 2 === 1);
    rIdx += 1;
  });

  ws.columns = headers.map(() => ({ width: 18 }));
}

function buildDailyReportSheet(
  wb: ExcelJS.Workbook,
  records: CustomerInteractionRecord[],
  generatedAt: Date,
  filterSummary: string,
): void {
  const ws = wb.addWorksheet('Daily Report');
  const headers = [
    'Date',
    'Total Visits',
    'Completed',
    'Avg Waiting Time',
    'Avg Service Time',
    'Successful Sales',
    'Conversion Rate',
    'Sales Revenue (₹)',
  ];
  const headerRow = addBrandedSheetHeader(ws, 'Daily Performance Report', headers.length, generatedAt, filterSummary);
  styleTableHeaderRow(ws, headerRow, headers);

  const byDate = new Map<string, CustomerInteractionRecord[]>();
  for (const r of records) {
    const arr = byDate.get(r.date) ?? [];
    arr.push(r);
    byDate.set(r.date, arr);
  }
  const dates = Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a));

  let rIdx = headerRow + 1;
  let sumVisits = 0;
  let sumCompleted = 0;
  let sumSales = 0;
  let sumRev = 0;

  dates.forEach((d, idx) => {
    const recs = byDate.get(d)!;
    const comp = recs.filter(isCompletedInteraction);
    const waits = recs
      .map((r) => r.waitingDurationSeconds)
      .filter((v): v is number => v !== null && v >= 0);
    const servs = comp
      .map((r) => r.serviceDurationSeconds)
      .filter((v): v is number => v !== null && v > 0);
    const eligible = comp.filter(isEligibleSalesOpportunity);
    const sales = comp.filter((r) => r.purchaseStatus === 'PURCHASED');
    const rev = sales.reduce((s, r) => s + (r.purchaseAmount ?? 0), 0);

    sumVisits += recs.length;
    sumCompleted += comp.length;
    sumSales += sales.length;
    sumRev += rev;

    const row = ws.getRow(rIdx);
    row.getCell(1).value = toExcelDateOnly(d);
    row.getCell(1).numFmt = 'yyyy-mm-dd';
    row.getCell(2).value = recs.length;
    row.getCell(3).value = comp.length;
    row.getCell(4).value =
      waits.length > 0 ? toExcelDuration(Math.round(waits.reduce((a, b) => a + b, 0) / waits.length)) : 'N/A';
    if (waits.length > 0) row.getCell(4).numFmt = '[h]:mm:ss';
    row.getCell(5).value =
      servs.length > 0 ? toExcelDuration(Math.round(servs.reduce((a, b) => a + b, 0) / servs.length)) : 'N/A';
    if (servs.length > 0) row.getCell(5).numFmt = '[h]:mm:ss';
    row.getCell(6).value = sales.length;
    row.getCell(7).value = eligible.length > 0 ? sales.length / eligible.length : 'N/A';
    if (eligible.length > 0) row.getCell(7).numFmt = '0.0%';
    row.getCell(8).value = rev;
    row.getCell(8).numFmt = '₹#,##0';

    applyZebraAndBorders(ws, rIdx, headers.length, idx % 2 === 1);
    rIdx += 1;
  });

  const tot = ws.getRow(rIdx);
  tot.getCell(1).value = 'TOTAL';
  tot.getCell(2).value = sumVisits;
  tot.getCell(3).value = sumCompleted;
  tot.getCell(6).value = sumSales;
  tot.getCell(8).value = sumRev;
  tot.getCell(8).numFmt = '₹#,##0';
  styleTotalsRow(ws, rIdx, headers.length);

  ws.columns = headers.map(() => ({ width: 18 }));
}

function buildHourlyAnalysisSheet(
  wb: ExcelJS.Workbook,
  analytics: AnalyticsDashboardResponse,
  generatedAt: Date,
  filterSummary: string,
): void {
  const ws = wb.addWorksheet('Hourly Analysis');
  const headers = ['Hour', 'Customer Arrivals', 'Completed Services', 'Avg Waiting Time', 'Sales Count', 'Sales Revenue (₹)'];
  const headerRow = addBrandedSheetHeader(ws, 'Hourly Traffic & Sales Analysis', headers.length, generatedAt, filterSummary);
  styleTableHeaderRow(ws, headerRow, headers);

  let rIdx = headerRow + 1;
  analytics.businessAnalytics.hourlyDistribution.forEach((h, idx) => {
    const row = ws.getRow(rIdx);
    row.getCell(1).value = h.label;
    row.getCell(2).value = h.arrivals;
    row.getCell(3).value = h.completed;
    row.getCell(4).value = toExcelDuration(h.avgWaitSeconds);
    if (h.avgWaitSeconds !== null) row.getCell(4).numFmt = '[h]:mm:ss';
    row.getCell(5).value = h.sales;
    row.getCell(6).value = h.revenue;
    row.getCell(6).numFmt = '₹#,##0';
    applyZebraAndBorders(ws, rIdx, headers.length, idx % 2 === 1);
    rIdx += 1;
  });

  ws.columns = headers.map(() => ({ width: 18 }));
}

function buildSalesReportSheet(
  wb: ExcelJS.Workbook,
  records: CustomerInteractionRecord[],
  generatedAt: Date,
  filterSummary: string,
): void {
  const ws = wb.addWorksheet('Sales Report');
  const headers = [
    'Visit ID',
    'Date',
    'Staff Name',
    'Counter',
    'Visit Purpose',
    'Service Time',
    'Purchase Amount (₹)',
    'Completed At',
    'Remarks',
  ];
  const headerRow = addBrandedSheetHeader(ws, 'Recorded Sales Report', headers.length, generatedAt, filterSummary);
  styleTableHeaderRow(ws, headerRow, headers);

  const sales = records.filter((r) => r.purchaseStatus === 'PURCHASED');
  let rIdx = headerRow + 1;
  let totalRev = 0;

  sales.forEach((rec, idx) => {
    const row = ws.getRow(rIdx);
    row.getCell(1).value = sanitizeExcelCell(rec.visitId);
    row.getCell(2).value = toExcelDateOnly(rec.date);
    row.getCell(2).numFmt = 'yyyy-mm-dd';
    row.getCell(3).value = sanitizeExcelCell(rec.staffName);
    row.getCell(4).value = sanitizeExcelCell(rec.counterLabel);
    row.getCell(5).value = sanitizeExcelCell(rec.visitPurpose);
    row.getCell(6).value = toExcelDuration(rec.serviceDurationSeconds);
    if (rec.serviceDurationSeconds !== null) row.getCell(6).numFmt = '[h]:mm:ss';
    row.getCell(7).value = rec.purchaseAmount ?? 0;
    row.getCell(7).numFmt = '₹#,##0';
    totalRev += rec.purchaseAmount ?? 0;
    const endD = toExcelISTDate(rec.serviceEndTime);
    row.getCell(8).value = endD ?? 'N/A';
    if (endD) row.getCell(8).numFmt = 'hh:mm:ss AM/PM';
    row.getCell(9).value = sanitizeExcelCell(rec.remarks);
    applyZebraAndBorders(ws, rIdx, headers.length, idx % 2 === 1);
    rIdx += 1;
  });

  const tot = ws.getRow(rIdx);
  tot.getCell(1).value = `TOTAL SALES (${sales.length})`;
  tot.getCell(7).value = totalRev;
  tot.getCell(7).numFmt = '₹#,##0';
  styleTotalsRow(ws, rIdx, headers.length);

  ws.columns = [
    { width: 20 },
    { width: 13 },
    { width: 14 },
    { width: 14 },
    { width: 22 },
    { width: 14 },
    { width: 18 },
    { width: 15 },
    { width: 38 },
  ];
}

function buildLostOpportunitiesSheet(
  wb: ExcelJS.Workbook,
  records: CustomerInteractionRecord[],
  generatedAt: Date,
  filterSummary: string,
): void {
  const ws = wb.addWorksheet('Lost Opportunities');
  const headers = [
    'Visit ID',
    'Date',
    'Staff Name',
    'Counter',
    'Visit Purpose',
    'Outcome',
    'Unsuccessful Sale Reason',
    'Follow-up Required',
    'Follow-up Date',
    'Remarks',
  ];
  const headerRow = addBrandedSheetHeader(ws, 'Lost Sales Opportunities', headers.length, generatedAt, filterSummary);
  styleTableHeaderRow(ws, headerRow, headers);

  const lost = records.filter(
    (r) => isEligibleSalesOpportunity(r) && r.purchaseStatus !== 'PURCHASED',
  );
  let rIdx = headerRow + 1;
  lost.forEach((rec, idx) => {
    const row = ws.getRow(rIdx);
    row.getCell(1).value = sanitizeExcelCell(rec.visitId);
    row.getCell(2).value = toExcelDateOnly(rec.date);
    row.getCell(2).numFmt = 'yyyy-mm-dd';
    row.getCell(3).value = sanitizeExcelCell(rec.staffName);
    row.getCell(4).value = sanitizeExcelCell(rec.counterLabel);
    row.getCell(5).value = sanitizeExcelCell(rec.visitPurpose);
    row.getCell(6).value = sanitizeExcelCell(rec.serviceOutcome ?? '');
    row.getCell(7).value = sanitizeExcelCell(rec.unsuccessfulSaleReason ?? 'Unspecified');
    row.getCell(8).value = rec.followUpRequired ? 'Yes' : 'No';
    const fuD = toExcelDateOnly(rec.followUpDate);
    row.getCell(9).value = fuD ?? '';
    if (fuD) row.getCell(9).numFmt = 'yyyy-mm-dd';
    row.getCell(10).value = sanitizeExcelCell(rec.remarks);
    applyZebraAndBorders(ws, rIdx, headers.length, idx % 2 === 1);
    rIdx += 1;
  });

  ws.columns = [
    { width: 20 },
    { width: 13 },
    { width: 14 },
    { width: 14 },
    { width: 22 },
    { width: 20 },
    { width: 26 },
    { width: 16 },
    { width: 14 },
    { width: 38 },
  ];
}

function buildFollowUpReportSheet(
  wb: ExcelJS.Workbook,
  records: CustomerInteractionRecord[],
  generatedAt: Date,
  filterSummary: string,
  todayStr: string,
): void {
  const ws = wb.addWorksheet('Follow-up Report');
  const headers = [
    'Visit ID',
    'Visit Date',
    'Staff Name',
    'Counter',
    'Visit Purpose',
    'Outcome',
    'Follow-up Date',
    'Follow-up Status',
    'Remarks',
  ];
  const headerRow = addBrandedSheetHeader(ws, 'Customer Follow-up Tracker', headers.length, generatedAt, filterSummary);
  styleTableHeaderRow(ws, headerRow, headers);

  const followUps = records.filter((r) => r.followUpRequired);
  let rIdx = headerRow + 1;
  followUps.forEach((rec, idx) => {
    const statusLabel = rec.followUpCompleted
      ? 'Completed'
      : rec.followUpDate && rec.followUpDate < todayStr
        ? 'Overdue'
        : 'Pending';

    const row = ws.getRow(rIdx);
    row.getCell(1).value = sanitizeExcelCell(rec.visitId);
    row.getCell(2).value = toExcelDateOnly(rec.date);
    row.getCell(2).numFmt = 'yyyy-mm-dd';
    row.getCell(3).value = sanitizeExcelCell(rec.staffName);
    row.getCell(4).value = sanitizeExcelCell(rec.counterLabel);
    row.getCell(5).value = sanitizeExcelCell(rec.visitPurpose);
    row.getCell(6).value = sanitizeExcelCell(rec.serviceOutcome ?? '');
    const fuD = toExcelDateOnly(rec.followUpDate);
    row.getCell(7).value = fuD ?? 'Not Set';
    if (fuD) row.getCell(7).numFmt = 'yyyy-mm-dd';
    row.getCell(8).value = statusLabel;
    row.getCell(9).value = sanitizeExcelCell(rec.remarks);
    applyZebraAndBorders(ws, rIdx, headers.length, idx % 2 === 1);

    if (statusLabel === 'Overdue') {
      row.getCell(8).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      row.getCell(8).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB42318' } };
    } else if (statusLabel === 'Completed') {
      row.getCell(8).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F4EA' } };
      row.getCell(8).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F7A4C' } };
    } else {
      row.getCell(8).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF9C3' } };
      row.getCell(8).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF854D0E' } };
    }
    rIdx += 1;
  });

  ws.columns = [
    { width: 20 },
    { width: 13 },
    { width: 14 },
    { width: 14 },
    { width: 22 },
    { width: 20 },
    { width: 15 },
    { width: 15 },
    { width: 38 },
  ];
}

function buildCounterPerformanceSheet(
  wb: ExcelJS.Workbook,
  analytics: AnalyticsDashboardResponse,
  generatedAt: Date,
  filterSummary: string,
): void {
  const ws = wb.addWorksheet('Counter Performance');
  const headers = [
    'Counter',
    'Total Customers',
    'Completed Sessions',
    'Avg Service Time',
    'Avg Waiting Time',
    'Successful Sales',
    'Sales Revenue (₹)',
    'Utilization',
  ];
  const headerRow = addBrandedSheetHeader(ws, 'Counter Productivity Report', headers.length, generatedAt, filterSummary);
  styleTableHeaderRow(ws, headerRow, headers);

  let rIdx = headerRow + 1;
  analytics.businessAnalytics.counterDistribution.forEach((c, idx) => {
    const row = ws.getRow(rIdx);
    row.getCell(1).value = sanitizeExcelCell(c.counterLabel);
    row.getCell(2).value = c.customers;
    row.getCell(3).value = c.completed;
    row.getCell(4).value = toExcelDuration(c.avgServiceSeconds);
    if (c.avgServiceSeconds !== null) row.getCell(4).numFmt = '[h]:mm:ss';
    row.getCell(5).value = toExcelDuration(c.avgWaitSeconds);
    if (c.avgWaitSeconds !== null) row.getCell(5).numFmt = '[h]:mm:ss';
    row.getCell(6).value = c.sales;
    row.getCell(7).value = c.revenue;
    row.getCell(7).numFmt = '₹#,##0';
    row.getCell(8).value = c.utilizationPercent !== null ? c.utilizationPercent / 100 : 'N/A';
    if (c.utilizationPercent !== null) row.getCell(8).numFmt = '0.0%';
    applyZebraAndBorders(ws, rIdx, headers.length, idx % 2 === 1);
    rIdx += 1;
  });

  ws.columns = headers.map(() => ({ width: 18 }));
}

function buildStaffActivitySheet(
  wb: ExcelJS.Workbook,
  activities: StaffDailyActivityRecord[],
  generatedAt: Date,
  filterSummary: string,
): void {
  const ws = wb.addWorksheet('Staff Activity');
  const headers = [
    'Date',
    'Staff Name',
    'Counter',
    'Login Time',
    'Logout Time',
    'Logged-in Duration',
    'Break Duration',
    'Customer Handling Duration',
    'Available Duration',
    'Sessions Completed',
  ];
  const headerRow = addBrandedSheetHeader(ws, 'Staff Daily Activity & Attendance Log', headers.length, generatedAt, filterSummary);
  styleTableHeaderRow(ws, headerRow, headers);

  const sorted = [...activities].sort((a, b) => b.date.localeCompare(a.date));
  let rIdx = headerRow + 1;
  sorted.forEach((a, idx) => {
    const row = ws.getRow(rIdx);
    row.getCell(1).value = toExcelDateOnly(a.date);
    row.getCell(1).numFmt = 'yyyy-mm-dd';
    row.getCell(2).value = sanitizeExcelCell(a.staffName);
    row.getCell(3).value = sanitizeExcelCell(a.counterLabel);
    const inD = toExcelISTDate(a.loginTime);
    row.getCell(4).value = inD ?? 'N/A';
    if (inD) row.getCell(4).numFmt = 'hh:mm:ss AM/PM';
    const outD = toExcelISTDate(a.logoutTime);
    row.getCell(5).value = outD ?? 'Active Shift';
    if (outD) row.getCell(5).numFmt = 'hh:mm:ss AM/PM';
    row.getCell(6).value = toExcelDuration(a.loggedInSeconds);
    row.getCell(6).numFmt = '[h]:mm:ss';
    row.getCell(7).value = toExcelDuration(a.breakSeconds);
    row.getCell(7).numFmt = '[h]:mm:ss';
    row.getCell(8).value = toExcelDuration(a.handlingSeconds);
    row.getCell(8).numFmt = '[h]:mm:ss';
    row.getCell(9).value = toExcelDuration(a.availableSeconds);
    row.getCell(9).numFmt = '[h]:mm:ss';
    row.getCell(10).value = a.sessionsCompleted;

    applyZebraAndBorders(ws, rIdx, headers.length, idx % 2 === 1);
    rIdx += 1;
  });

  ws.columns = headers.map(() => ({ width: 18 }));
}
