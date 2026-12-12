import React, { useState } from 'react';
import { Calendar, Filter, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button, GlassCard } from '@oddform/ui';
import type {
  AnalyticsFilterParams,
  DateFilterPreset,
  DemoAccountId,
  DemoCategoryConfig,
  InteractionSessionStatus,
  PurchaseStatus,
} from '@oddform/types';

export interface AnalyticsFilterBarProps {
  filters: AnalyticsFilterParams;
  onChange: (next: AnalyticsFilterParams) => void;
  onClear: () => void;
  categories?: DemoCategoryConfig;
  totalMatching?: number;
}

const DATE_PRESETS: Array<{ value: DateFilterPreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'last_15_days', label: 'Last 15 Days' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'previous_month', label: 'Previous Month' },
  { value: 'custom', label: 'Custom Range' },
];

const SELECT_CLASS =
  'h-9 rounded-[12px] border border-[var(--border-glass-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-start)]';

export const AnalyticsFilterBar: React.FC<AnalyticsFilterBarProps> = ({
  filters,
  onChange,
  onClear,
  categories,
  totalMatching,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const update = (patch: Partial<AnalyticsFilterParams>) => {
    onChange({ ...filters, ...patch });
  };

  return (
    <GlassCard variant="secondary" padding="md" className="space-y-3">
      {/* Date Preset Pills + Primary Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] mr-1">
            <Calendar className="h-3.5 w-3.5" strokeWidth={1.75} />
            Date:
          </span>
          {DATE_PRESETS.map((p) => {
            const active = (filters.datePreset ?? 'last_30_days') === p.value;
            return (
              <button
                key={p.value}
                type="button"
                onClick={() => update({ datePreset: p.value })}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'btn-primary-pill'
                    : 'border border-[var(--border-glass-subtle)] bg-[var(--bg-card-primary-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {totalMatching !== undefined && (
            <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
              {totalMatching.toLocaleString('en-IN')} matching
            </span>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowAdvanced((v) => !v)}
            leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />}
          >
            {showAdvanced ? 'Less Filters' : 'More Filters'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClear}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />}
          >
            Clear
          </Button>
        </div>
      </div>

      {/* Custom Date Range Pickers */}
      {filters.datePreset === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <span>From</span>
            <input
              type="date"
              value={filters.startDate ?? ''}
              onChange={(e) => update({ startDate: e.target.value })}
              className={SELECT_CLASS}
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <span>To</span>
            <input
              type="date"
              value={filters.endDate ?? ''}
              onChange={(e) => update({ endDate: e.target.value })}
              className={SELECT_CLASS}
            />
          </label>
        </div>
      )}

      {/* Core Dropdown Filters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <select
          aria-label="Filter by staff"
          value={filters.staffId ?? 'all'}
          onChange={(e) => update({ staffId: e.target.value as DemoAccountId | 'all' })}
          className={SELECT_CLASS}
        >
          <option value="all">All Staff</option>
          <option value="demo-staff-01">Anu (Counter 01)</option>
          <option value="demo-staff-02">Joel (Counter 02)</option>
        </select>

        <select
          aria-label="Filter by counter"
          value={filters.counterId ?? 'all'}
          onChange={(e) => update({ counterId: e.target.value })}
          className={SELECT_CLASS}
        >
          <option value="all">All Counters</option>
          <option value="counter-01">Counter 01</option>
          <option value="counter-02">Counter 02</option>
        </select>

        <select
          aria-label="Filter by visit purpose"
          value={filters.visitPurpose ?? 'all'}
          onChange={(e) => update({ visitPurpose: e.target.value })}
          className={SELECT_CLASS}
        >
          <option value="all">All Purposes</option>
          {(categories?.visitPurposes ?? []).map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by outcome"
          value={filters.serviceOutcome ?? 'all'}
          onChange={(e) => update({ serviceOutcome: e.target.value })}
          className={SELECT_CLASS}
        >
          <option value="all">All Outcomes</option>
          {(categories?.serviceOutcomes ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by purchase status"
          value={filters.purchaseStatus ?? 'all'}
          onChange={(e) => update({ purchaseStatus: e.target.value as PurchaseStatus | 'all' })}
          className={SELECT_CLASS}
        >
          <option value="all">All Purchase States</option>
          <option value="PURCHASED">Purchased</option>
          <option value="NOT_PURCHASED">Not Purchased</option>
          <option value="NOT_APPLICABLE">Non-Sales / N/A</option>
        </select>

        <select
          aria-label="Filter by session status"
          value={filters.status ?? 'all'}
          onChange={(e) => update({ status: e.target.value as InteractionSessionStatus | 'all' })}
          className={SELECT_CLASS}
        >
          <option value="all">All Statuses</option>
          <option value="COMPLETED">Completed</option>
          <option value="ATTENDING">Attending</option>
          <option value="WAITING">Waiting</option>
          <option value="FOLLOW_UP_REQUIRED">Follow-up Required</option>
          <option value="CUSTOMER_LEFT">Customer Left</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {/* Advanced Numeric & Follow-up Filters */}
      {showAdvanced && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-[var(--border-divider)] pt-2.5">
          <select
            aria-label="Filter by follow-up status"
            value={filters.followUpStatus ?? 'all'}
            onChange={(e) =>
              update({
                followUpStatus: e.target.value as AnalyticsFilterParams['followUpStatus'],
              })
            }
            className={SELECT_CLASS}
          >
            <option value="all">All Follow-up States</option>
            <option value="required">Follow-up Required</option>
            <option value="pending">Pending Follow-up</option>
            <option value="overdue">Overdue Follow-up</option>
            <option value="completed">Follow-up Completed</option>
            <option value="none">No Follow-up</option>
          </select>

          <div className="flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
            <input
              type="number"
              min={0}
              placeholder="Min wait (min)"
              value={
                filters.minWaitSeconds !== undefined
                  ? Math.round(filters.minWaitSeconds / 60)
                  : ''
              }
              onChange={(e) =>
                update({
                  minWaitSeconds: e.target.value ? Number(e.target.value) * 60 : undefined,
                })
              }
              className={`${SELECT_CLASS} w-full`}
            />
          </div>

          <input
            type="number"
            min={0}
            placeholder="Min service (min)"
            value={
              filters.minServiceSeconds !== undefined
                ? Math.round(filters.minServiceSeconds / 60)
                : ''
            }
            onChange={(e) =>
              update({
                minServiceSeconds: e.target.value ? Number(e.target.value) * 60 : undefined,
              })
            }
            className={`${SELECT_CLASS} w-full`}
          />

          <input
            type="number"
            min={0}
            step={500}
            placeholder="Min amount (₹)"
            value={filters.minAmount ?? ''}
            onChange={(e) =>
              update({
                minAmount: e.target.value ? Number(e.target.value) : undefined,
              })
            }
            className={`${SELECT_CLASS} w-full`}
          />
        </div>
      )}
    </GlassCard>
  );
};
