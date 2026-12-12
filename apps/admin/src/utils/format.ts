import type { InteractionSessionStatus } from '@oddform/types';

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationVerbose(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || totalSeconds < 0) return 'N/A';
  const safe = Math.floor(totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatCurrencyINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return 'N/A';
  return `${value.toFixed(1)}%`;
}

export function formatElapsedSince(isoTimestamp: string, nowMs: number): string {
  const startedMs = new Date(isoTimestamp).getTime();
  if (Number.isNaN(startedMs)) return '00:00';
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - startedMs) / 1000));
  return formatDuration(elapsedSeconds);
}

export function formatTime(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) return 'N/A';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return date.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function availabilityLabel(state: 'AVAILABLE' | 'BUSY' | 'AWAY'): string {
  if (state === 'AVAILABLE') return 'Available';
  if (state === 'BUSY') return 'Busy';
  return 'Away';
}

export function availabilityTone(
  state: 'AVAILABLE' | 'BUSY' | 'AWAY',
): 'positive' | 'warning' | 'neutral' {
  if (state === 'AVAILABLE') return 'positive';
  if (state === 'BUSY') return 'warning';
  return 'neutral';
}

export function counterTone(
  state: 'OPEN' | 'BUSY' | 'PAUSED',
): 'positive' | 'warning' | 'neutral' {
  if (state === 'OPEN') return 'positive';
  if (state === 'BUSY') return 'warning';
  return 'neutral';
}

export function interactionStatusStyle(status: InteractionSessionStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'COMPLETED':
      return {
        label: 'Completed',
        className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      };
    case 'ATTENDING':
      return {
        label: 'Attending',
        className: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
      };
    case 'WAITING':
      return {
        label: 'Waiting',
        className: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
      };
    case 'FOLLOW_UP_REQUIRED':
      return {
        label: 'Follow-up Required',
        className: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        className: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30',
      };
    case 'CUSTOMER_LEFT':
      return {
        label: 'Customer Left',
        className: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30',
      };
  }
}
