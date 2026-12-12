import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, Download, FileSpreadsheet, Loader2, XCircle } from 'lucide-react';
import { Button } from '@oddform/ui';
import type { AnalyticsFilterParams, DemoAccountId, ExcelExportType } from '@oddform/types';
import { webApi } from '../api';

export interface ExcelExportMenuProps {
  token: string;
  filters: AnalyticsFilterParams;
  staffOptions?: Array<{ id: DemoAccountId; name: string }>;
}

interface ExportOption {
  id: string;
  label: string;
  description: string;
  type: ExcelExportType;
  staffId?: DemoAccountId;
}

export const ExcelExportMenu: React.FC<ExcelExportMenuProps> = ({
  token,
  filters,
  staffOptions = [
    { id: 'demo-staff-01', name: 'Anu' },
    { id: 'demo-staff-02', name: 'Joel' },
  ],
}) => {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const options: ExportOption[] = [
    {
      id: 'complete',
      label: 'Complete Business Report (10 Sheets)',
      description: 'Executive Summary, Activity, Staff, Daily, Hourly, Sales, Lost, Follow-ups, Counters, Shifts',
      type: 'complete',
    },
    {
      id: 'filtered',
      label: 'Export Filtered Records',
      description: 'All matching records for current active filters (across all pages)',
      type: 'filtered',
    },
    {
      id: 'all',
      label: 'Export All Records',
      description: 'Complete 30-day dataset without date restrictions',
      type: 'all',
    },
    {
      id: 'today',
      label: "Export Today's Report",
      description: 'Today (Asia/Kolkata IST) customer interactions & summary',
      type: 'today',
    },
    {
      id: 'daily',
      label: 'Export Daily Report',
      description: 'Daily operational report for today',
      type: 'daily',
    },
    {
      id: 'weekly',
      label: 'Export Weekly Report (Last 7 Days)',
      description: '7-day operational and sales workbook',
      type: 'weekly',
    },
    {
      id: 'monthly',
      label: 'Export Monthly Report (Last 30 Days)',
      description: '30-day complete monthly workbook',
      type: 'monthly',
    },
    {
      id: 'custom',
      label: 'Export Custom Date Range',
      description: 'Uses your currently selected custom date range & filters',
      type: 'custom',
    },
    ...staffOptions.map((s) => ({
      id: `staff-${s.id}`,
      label: `Individual Staff Report — ${s.name}`,
      description: `Performance, sales, and customer records for ${s.name}`,
      type: 'staff' as ExcelExportType,
      staffId: s.id,
    })),
  ];

  const handleExport = async (opt: ExportOption) => {
    setExporting(opt.id);
    setToast(null);
    try {
      const effectiveFilters: AnalyticsFilterParams = {
        ...filters,
        staffId: opt.staffId ?? filters.staffId,
      };
      const res = await webApi.downloadExcelReport(token, opt.type, effectiveFilters);
      setOpen(false);
      setToast({
        kind: 'success',
        message: `Downloaded ${res.filename} (${res.recordCount} records)`,
      });
    } catch (err) {
      setToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Excel export failed.',
      });
    } finally {
      setExporting(null);
    }
  };

  return (
    <div ref={containerRef} className="relative inline-flex flex-col items-end">
      <Button
        variant="primary"
        size="sm"
        disabled={exporting !== null}
        onClick={() => setOpen((prev) => !prev)}
        leftIcon={
          exporting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
          ) : (
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
          )
        }
      >
        <span>{exporting ? 'Generating Excel...' : 'Download Excel'}</span>
        <ChevronDown className="h-3.5 w-3.5 ml-1" strokeWidth={1.75} />
      </Button>

      {open && (
        <div
          role="menu"
          className="glass-surface absolute right-0 top-full z-50 mt-2 w-80 max-h-[75vh] overflow-y-auto rounded-[18px] p-2 shadow-xl"
        >
          <div className="flex items-center gap-2 border-b border-[var(--border-divider)] px-2.5 py-2 mb-1">
            <FileSpreadsheet className="h-4 w-4 text-[var(--accent-start)]" strokeWidth={1.75} />
            <div>
              <div className="text-xs font-medium text-[var(--text-primary)]">
                Microsoft Excel (.xlsx) Export
              </div>
              <div className="text-[10px] text-[var(--text-secondary)]">
                Genuine formatted multi-sheet workbooks
              </div>
            </div>
          </div>

          <div className="space-y-1">
            {options.map((opt) => {
              const busy = exporting === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitem"
                  disabled={exporting !== null}
                  onClick={() => void handleExport(opt)}
                  className="flex w-full items-start justify-between gap-2 rounded-[12px] px-2.5 py-2 text-left transition-colors hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--text-primary)]">
                      {opt.label}
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)] leading-snug">
                      {opt.description}
                    </div>
                  </div>
                  {busy && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent-start)] mt-0.5" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-[14px] border px-4 py-2.5 text-xs shadow-lg backdrop-blur-md ${
            toast.kind === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
              : 'border-[var(--status-danger)] bg-[var(--status-danger-bg)] text-[var(--status-danger)]'
          }`}
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          ) : (
            <XCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};
