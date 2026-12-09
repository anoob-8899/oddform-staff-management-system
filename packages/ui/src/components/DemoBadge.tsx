import React from 'react';
import { Sparkles } from 'lucide-react';

export interface DemoBadgeProps {
  label?: string;
  className?: string;
}

export const DemoBadge: React.FC<DemoBadgeProps> = ({
  label = 'Demo Preview Data',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-secondary)] ${className}`.trim()}
    >
      <Sparkles className="h-2.5 w-2.5" strokeWidth={1.75} aria-hidden="true" />
      {label}
    </span>
  );
};
