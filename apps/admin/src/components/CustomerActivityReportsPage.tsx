import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Plus,
  Search,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Button, GlassCard, Input, ModalDialog } from '@oddform/ui';
import type {
  AnalyticsFilterParams,
  CustomerInteractionRecord,
  DemoCategoryConfig,
  PaginatedInteractionsResponse,
} from '@oddform/types';
import { webApi } from '../api';
import {
  formatCurrencyINR,
  formatDurationVerbose,
  formatElapsedSince,
  formatTime,
  interactionStatusStyle,
} from '../utils/format';
import { AnalyticsFilterBar } from './AnalyticsFilterBar';
import { ExcelExportMenu } from './ExcelExportMenu';

export interface CustomerActivityReportsPageProps {
  token: string;
  filters: AnalyticsFilterParams;
  onFiltersChange: (next: AnalyticsFilterParams) => void;
  onClearFilters: () => void;
  categories?: DemoCategoryConfig;
  socketConnected: boolean;
  liveSyncNonce: number;
  nowMs: number;
}

type ColumnKey =
  | 'visitId'
  | 'date'
  | 'staffName'
  | 'counterLabel'
  | 'arrivalTime'
  | 'serviceStartTime'
  | 'serviceEndTime'
  | 'waitingDurationSeconds'
  | 'serviceDurationSeconds'
  | 'totalVisitDurationSeconds'
  | 'visitPurpose'
  | 'serviceOutcome'
  | 'purchaseAmount'
  | 'followUp'
  | 'status'
  | 'remarks';

const ALL_COLUMNS: Array<{ key: ColumnKey; label: string; sortable: boolean; align?: 'right' }> = [
  { key: 'visitId', label: 'Visit ID', sortable: true },
  { key: 'date', label: 'Date', sortable: true },
  { key: 'staffName', label: 'Staff Name', sortable: true },
  { key: 'counterLabel', label: 'Counter', sortable: true },
  { key: 'arrivalTime', label: 'Arrival Time', sortable: true },
  { key: 'serviceStartTime', label: 'Start Time', sortable: true },
  { key: 'serviceEndTime', label: 'End Time', sortable: false },
  { key: 'waitingDurationSeconds', label: 'Waiting Time', sortable: true, align: 'right' },
  { key: 'serviceDurationSeconds', label: 'Service Time', sortable: true, align: 'right' },
  { key: 'totalVisitDurationSeconds', label: 'Total Time', sortable: true, align: 'right' },
  { key: 'visitPurpose', label: 'Visit Purpose', sortable: true },
  { key: 'serviceOutcome', label: 'Outcome', sortable: true },
  { key: 'purchaseAmount', label: 'Purchase Amount', sortable: true, align: 'right' },
  { key: 'followUp', label: 'Follow-up', sortable: false },
  { key: 'status', label: 'Status', sortable: true },
  { key: 'remarks', label: 'Remarks', sortable: false },
];

export const CustomerActivityReportsPage: React.FC<CustomerActivityReportsPageProps> = ({
  token,
  filters,
  onFiltersChange,
  onClearFilters,
  categories,
  socketConnected,
  liveSyncNonce,
  nowMs,
}) => {
  const [data, setData] = useState<PaginatedInteractionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortBy, setSortBy] = useState<string>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [visibleCols, setVisibleCols] = useState<Set<ColumnKey>>(
    () => new Set(ALL_COLUMNS.map((c) => c.key)),
  );
  const [colMenuOpen, setColMenuOpen] = useState(false);

  const [selectedRecord, setSelectedRecord] = useState<CustomerInteractionRecord | null>(null);
  const [updatingFollowUp, setUpdatingFollowUp] = useState(false);

  // Quick Register Arrival Modal (so reception/manager/admin can add a waiting customer live)
  const [arrivalModalOpen, setArrivalModalOpen] = useState(false);
  const [arrivalPurpose, setArrivalPurpose] = useState('Product Purchase');
  const [arrivalCounter, setArrivalCounter] = useState('');
  const [registeringArrival, setRegisteringArrival] = useState(false);

  const loadInteractions = useCallback(async () => {
    setError(null);
    try {
      const res = await webApi.getInteractions(token, filters, {
        page,
        pageSize,
        sortBy,
        sortDir,
      });
      setData(res);
      setLastSyncedAt(res.serverTime);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer interactions.');
    } finally {
      setLoading(false);
    }
  }, [token, filters, page, pageSize, sortBy, sortDir]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [filters]);

  // Reload on filter/paging change OR real-time Socket.IO interaction update (no full page refresh!)
  useEffect(() => {
    void loadInteractions();
  }, [loadInteractions, liveSyncNonce]);

  const handleSort = (key: string) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir('desc');
    }
  };

  const toggleColumn = (key: ColumnKey) => {
    setVisibleCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        if (next.size > 3) next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleToggleFollowUp = async (rec: CustomerInteractionRecord) => {
    setUpdatingFollowUp(true);
    try {
      const updated = await webApi.updateFollowUp(token, rec.visitId, !rec.followUpCompleted);
      setSelectedRecord(updated);
      await loadInteractions();
    } finally {
      setUpdatingFollowUp(false);
    }
  };

  const handleRegisterArrival = async () => {
    setRegisteringArrival(true);
    try {
      await webApi.registerArrival(token, arrivalPurpose, arrivalCounter || undefined);
      setArrivalModalOpen(false);
      await loadInteractions();
    } finally {
      setRegisteringArrival(false);
    }
  };

  const records = data?.records ?? [];
  const activeColumns = ALL_COLUMNS.filter((c) => visibleCols.has(c.key));

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[var(--text-primary)]">
            Customer Activity &amp; Reports
          </h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1">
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
            </span>
            {lastSyncedAt && (
              <span className="tabular-nums">· Last synced {formatTime(lastSyncedAt)} IST</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setArrivalModalOpen(true)}
            leftIcon={<UserPlus className="h-3.5 w-3.5" strokeWidth={1.75} />}
          >
            Register Arrival
          </Button>
          <ExcelExportMenu token={token} filters={filters} />
        </div>
      </div>

      {/* Advanced Filter Bar */}
      <AnalyticsFilterBar
        filters={filters}
        onChange={onFiltersChange}
        onClear={onClearFilters}
        categories={categories}
        totalMatching={data?.total}
      />

      {/* Search + Column Controls + Rows Per Page */}
      <GlassCard variant="primary" padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="w-full sm:w-80">
            <Input
              placeholder="Search Visit ID, token, staff, counter, purpose..."
              value={filters.search ?? ''}
              onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
              leftIcon={<Search className="h-3.5 w-3.5" strokeWidth={1.75} />}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Column visibility toggle */}
            <div className="relative">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setColMenuOpen((v) => !v)}
                leftIcon={<Columns3 className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                Columns ({visibleCols.size}/{ALL_COLUMNS.length})
              </Button>
              {colMenuOpen && (
                <div className="glass-surface absolute right-0 top-full z-40 mt-1.5 w-56 max-h-72 overflow-y-auto rounded-[16px] p-2.5 shadow-xl space-y-1">
                  {ALL_COLUMNS.map((col) => (
                    <label
                      key={col.key}
                      className="flex items-center gap-2 rounded-[8px] px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={visibleCols.has(col.key)}
                        onChange={() => toggleColumn(col.key)}
                        className="accent-[var(--accent-start)]"
                      />
                      <span>{col.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-full border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)]"
            >
              <option value={10}>10 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="rounded-[12px] border border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
            {error}
          </div>
        )}

        {/* Desktop & Tablet Real-Time Table with Sticky Header & Horizontal Scroll */}
        <div className="hidden md:block overflow-x-auto max-h-[60vh] overflow-y-auto rounded-[14px] border border-[var(--border-divider)]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[var(--bg-card-primary)] shadow-xs">
              <tr className="border-b border-[var(--border-divider)] text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                {activeColumns.map((col) => (
                  <th
                    key={col.key}
                    className={`py-2.5 px-3 font-medium whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <span>{col.label}</span>
                        {sortBy === col.key ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3" />
                          ) : (
                            <ArrowDown className="h-3 w-3" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-40" />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-divider)]">
              {loading && records.length === 0 ? (
                <tr>
                  <td colSpan={activeColumns.length} className="py-10 text-center text-[var(--text-secondary)]">
                    Loading customer interaction records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={activeColumns.length} className="py-10 text-center text-[var(--text-secondary)]">
                    No customer interaction records match the selected filters.
                  </td>
                </tr>
              ) : (
                records.map((rec) => {
                  const statusBadge = interactionStatusStyle(rec.status);
                  const liveWait =
                    rec.status === 'WAITING' && rec.arrivalTime
                      ? formatElapsedSince(rec.arrivalTime, nowMs)
                      : formatDurationVerbose(rec.waitingDurationSeconds);
                  const liveService =
                    rec.status === 'ATTENDING' && rec.serviceStartTime
                      ? formatElapsedSince(rec.serviceStartTime, nowMs)
                      : formatDurationVerbose(rec.serviceDurationSeconds);

                  return (
                    <tr
                      key={rec.visitId}
                      onClick={() => setSelectedRecord(rec)}
                      className="hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      {visibleCols.has('visitId') && (
                        <td className="py-2.5 px-3 font-medium text-[var(--text-primary)] whitespace-nowrap tabular-nums">
                          <div>{rec.visitId}</div>
                          <div className="text-[10px] text-[var(--text-secondary)]">#{rec.tokenNumber}</div>
                        </td>
                      )}
                      {visibleCols.has('date') && (
                        <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                          {rec.date}
                        </td>
                      )}
                      {visibleCols.has('staffName') && (
                        <td className="py-2.5 px-3 whitespace-nowrap font-medium text-[var(--text-primary)]">
                          {rec.staffName}
                        </td>
                      )}
                      {visibleCols.has('counterLabel') && (
                        <td className="py-2.5 px-3 whitespace-nowrap text-[var(--text-secondary)]">
                          {rec.counterLabel}
                        </td>
                      )}
                      {visibleCols.has('arrivalTime') && (
                        <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                          {formatTime(rec.arrivalTime)}
                        </td>
                      )}
                      {visibleCols.has('serviceStartTime') && (
                        <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                          {formatTime(rec.serviceStartTime)}
                        </td>
                      )}
                      {visibleCols.has('serviceEndTime') && (
                        <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                          {rec.status === 'ATTENDING' ? 'Live' : formatTime(rec.serviceEndTime)}
                        </td>
                      )}
                      {visibleCols.has('waitingDurationSeconds') && (
                        <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums text-[var(--text-primary)]">
                          {liveWait}
                        </td>
                      )}
                      {visibleCols.has('serviceDurationSeconds') && (
                        <td
                          className={`py-2.5 px-3 text-right whitespace-nowrap tabular-nums ${
                            rec.status === 'ATTENDING'
                              ? 'font-medium text-blue-600 dark:text-blue-400'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {liveService}
                        </td>
                      )}
                      {visibleCols.has('totalVisitDurationSeconds') && (
                        <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                          {formatDurationVerbose(rec.totalVisitDurationSeconds)}
                        </td>
                      )}
                      {visibleCols.has('visitPurpose') && (
                        <td className="py-2.5 px-3 whitespace-nowrap text-[var(--text-primary)]">
                          {rec.visitPurpose}
                        </td>
                      )}
                      {visibleCols.has('serviceOutcome') && (
                        <td className="py-2.5 px-3 whitespace-nowrap text-[var(--text-secondary)]">
                          {rec.serviceOutcome ?? '—'}
                        </td>
                      )}
                      {visibleCols.has('purchaseAmount') && (
                        <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums font-medium text-[var(--text-primary)]">
                          {formatCurrencyINR(rec.purchaseAmount)}
                        </td>
                      )}
                      {visibleCols.has('followUp') && (
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {rec.followUpRequired ? (
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                rec.followUpCompleted
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {rec.followUpCompleted ? 'Done' : rec.followUpDate ?? 'Pending'}
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)]">—</span>
                          )}
                        </td>
                      )}
                      {visibleCols.has('status') && (
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusBadge.className}`}
                          >
                            {statusBadge.label}
                          </span>
                        </td>
                      )}
                      {visibleCols.has('remarks') && (
                        <td className="py-2.5 px-3 max-w-[200px] truncate text-[var(--text-secondary)]">
                          {rec.remarks || '—'}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Responsive Mobile Card Layout */}
        <div className="md:hidden space-y-2.5">
          {records.map((rec) => {
            const statusBadge = interactionStatusStyle(rec.status);
            return (
              <div
                key={rec.visitId}
                onClick={() => setSelectedRecord(rec)}
                className="glass-card-secondary rounded-[14px] p-3 space-y-1.5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-primary)] tabular-nums">
                    {rec.visitId} · #{rec.tokenNumber}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusBadge.className}`}
                  >
                    {statusBadge.label}
                  </span>
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  {rec.staffName} · {rec.counterLabel} · {rec.visitPurpose}
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                  <span>
                    Wait: {formatDurationVerbose(rec.waitingDurationSeconds)} · Service:{' '}
                    {rec.status === 'ATTENDING' && rec.serviceStartTime
                      ? formatElapsedSince(rec.serviceStartTime, nowMs)
                      : formatDurationVerbose(rec.serviceDurationSeconds)}
                  </span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {formatCurrencyINR(rec.purchaseAmount)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Pagination Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[var(--text-secondary)]">
          <div className="tabular-nums">
            Showing {records.length === 0 ? 0 : (page - 1) * pageSize + 1}–
            {Math.min(page * pageSize, data?.total ?? 0)} of{' '}
            {(data?.total ?? 0).toLocaleString('en-IN')} matching records
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
            >
              Prev
            </Button>
            <span className="px-2 tabular-nums">
              Page {page} of {data?.totalPages ?? 1}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= (data?.totalPages ?? 1)}
              onClick={() => setPage((p) => p + 1)}
              rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
            >
              Next
            </Button>
          </div>
        </div>
      </GlassCard>

      {/* Individual Record Detail Modal */}
      <ModalDialog
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord ? `Visit ${selectedRecord.visitId}` : 'Visit Details'}
        subtitle={
          selectedRecord
            ? `Token #${selectedRecord.tokenNumber} · ${selectedRecord.date} · ${selectedRecord.counterLabel}`
            : undefined
        }
        footer={
          <div className="flex items-center gap-2">
            {selectedRecord?.followUpRequired && (
              <Button
                variant="secondary"
                size="sm"
                loading={updatingFollowUp}
                onClick={() => void handleToggleFollowUp(selectedRecord)}
                leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
              >
                {selectedRecord.followUpCompleted
                  ? 'Reopen Follow-up'
                  : 'Mark Follow-up Completed'}
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={() => setSelectedRecord(null)}>
              Close
            </Button>
          </div>
        }
      >
        {selectedRecord && (
          <dl className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Staff</dt>
              <dd className="font-medium text-[var(--text-primary)]">{selectedRecord.staffName}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Status</dt>
              <dd className="font-medium text-[var(--text-primary)]">
                {selectedRecord.status.replace(/_/g, ' ')}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Visit Purpose</dt>
              <dd className="font-medium text-[var(--text-primary)]">{selectedRecord.visitPurpose}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Service Outcome</dt>
              <dd className="font-medium text-[var(--text-primary)]">
                {selectedRecord.serviceOutcome ?? 'In Progress'}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Arrival Time</dt>
              <dd className="tabular-nums text-[var(--text-primary)]">
                {formatTime(selectedRecord.arrivalTime)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Waiting Duration</dt>
              <dd className="tabular-nums text-[var(--text-primary)]">
                {formatDurationVerbose(selectedRecord.waitingDurationSeconds)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Service Start</dt>
              <dd className="tabular-nums text-[var(--text-primary)]">
                {formatTime(selectedRecord.serviceStartTime)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Service End</dt>
              <dd className="tabular-nums text-[var(--text-primary)]">
                {formatTime(selectedRecord.serviceEndTime)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Service Duration</dt>
              <dd className="tabular-nums text-[var(--text-primary)]">
                {formatDurationVerbose(selectedRecord.serviceDurationSeconds)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Total Visit Time</dt>
              <dd className="tabular-nums text-[var(--text-primary)]">
                {formatDurationVerbose(selectedRecord.totalVisitDurationSeconds)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Purchase Amount</dt>
              <dd className="tabular-nums font-medium text-[var(--text-primary)]">
                {formatCurrencyINR(selectedRecord.purchaseAmount)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Lost Sale Reason</dt>
              <dd className="text-[var(--text-primary)]">
                {selectedRecord.unsuccessfulSaleReason ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Follow-up</dt>
              <dd className="text-[var(--text-primary)]">
                {selectedRecord.followUpRequired
                  ? `${selectedRecord.followUpCompleted ? 'Completed' : 'Pending'} (${selectedRecord.followUpDate ?? 'No date'})`
                  : 'Not required'}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Staff Remarks</dt>
              <dd className="mt-0.5 rounded-[10px] bg-[var(--bg-card-secondary-glass)] p-2.5 text-[var(--text-primary)]">
                {selectedRecord.remarks || 'No remarks recorded.'}
              </dd>
            </div>
          </dl>
        )}
      </ModalDialog>

      {/* Register Customer Arrival Modal */}
      <ModalDialog
        open={arrivalModalOpen}
        onClose={() => setArrivalModalOpen(false)}
        title="Register Customer Arrival"
        subtitle="Creates a WAITING token with server-authoritative arrival time for waiting duration tracking"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setArrivalModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={registeringArrival}
              onClick={() => void handleRegisterArrival()}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Add to Queue
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
              Visit Purpose
            </label>
            <select
              value={arrivalPurpose}
              onChange={(e) => setArrivalPurpose(e.target.value)}
              className="w-full h-9 rounded-[12px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)]"
            >
              {(categories?.visitPurposes ?? ['General Enquiry', 'Product Purchase']).map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
              Preferred Counter (Optional)
            </label>
            <select
              value={arrivalCounter}
              onChange={(e) => setArrivalCounter(e.target.value)}
              className="w-full h-9 rounded-[12px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)]"
            >
              <option value="">Any Available Counter</option>
              <option value="counter-01">Counter 01 (Anu)</option>
              <option value="counter-02">Counter 02 (Joel)</option>
            </select>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};
