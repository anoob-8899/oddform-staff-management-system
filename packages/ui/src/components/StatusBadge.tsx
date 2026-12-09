import React from 'react';

export type StatusTone = 'positive' | 'warning' | 'danger' | 'neutral';

export interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  dot?: boolean;
  className?: string;
}

const toneStyles: Record<StatusTone, { bg: string; text: string; dot: string }> = {
  positive: {
    bg: 'bg-[var(--status-positive-bg)]',
    text: 'text-[var(--status-positive)]',
    dot: 'bg-[var(--status-positive)]',
  },
  warning: {
    bg: 'bg-[var(--status-warning-bg)]',
    text: 'text-[var(--status-warning)]',
    dot: 'bg-[var(--status-warning)]',
  },
  danger: {
    bg: 'bg-[var(--status-danger-bg)]',
    text: 'text-[var(--status-danger)]',
    dot: 'bg-[var(--status-danger)]',
  },
  neutral: {
    bg: 'bg-[var(--status-neutral-bg)]',
    text: 'text-[var(--text-secondary)]',
    dot: 'bg-[var(--text-secondary)]',
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'neutral',
  dot = true,
  className = '',
}) => {
  const styles = toneStyles[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium tracking-[0.02em] ${styles.bg} ${styles.text} ${className}`.trim()}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} aria-hidden="true" />}
      {label}
    </span>
  );
};
