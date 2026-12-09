export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatElapsedSince(isoTimestamp: string, nowMs: number): string {
  const startedMs = new Date(isoTimestamp).getTime();
  if (Number.isNaN(startedMs)) return '00:00';
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - startedMs) / 1000));
  return formatDuration(elapsedSeconds);
}

export function formatTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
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
