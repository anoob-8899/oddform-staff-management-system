import React from 'react';

export interface StartupLoaderCardProps {
  /** Compact spacing for the 1/6-screen Electron desktop window */
  compact?: boolean;
  /** True after 15 seconds while cloud services are waking up */
  extendedWait?: boolean;
  /** Optional subtitle override before the 15-second wake-up notice */
  initialSubtitle?: string;
}

export const StartupLoaderCard: React.FC<StartupLoaderCardProps> = ({
  compact = false,
  extendedWait = false,
  initialSubtitle = 'Establishing secure connection...',
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`glass-card-secondary rounded-[16px] ${compact ? 'px-3 py-2.5' : 'px-4 py-3.5'}`}
    >
      <div className="flex items-center gap-3">
        <div className="relative h-7 w-7 shrink-0" aria-hidden="true">
          <span className="absolute inset-0 rounded-full border-2 border-[var(--border-divider)] opacity-55" />
          <span
            className="oddform-loader-ring absolute inset-0 rounded-full border-2 border-transparent"
            style={{
              borderTopColor: 'var(--accent-start)',
              borderRightColor: 'var(--accent-end)',
            }}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div
            className={`${compact ? 'text-xs' : 'text-sm'} font-medium tracking-[0.01em] text-[var(--text-primary)]`}
          >
            Connecting to Oddform...
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {extendedWait ? 'Starting services. This may take a moment.' : initialSubtitle}
          </p>
        </div>
      </div>

      <div
        className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--status-neutral-bg)]"
        aria-hidden="true"
      >
        <div
          className="oddform-loader-bar h-full w-2/5 rounded-full"
          style={{ background: 'var(--accent-gradient)' }}
        />
      </div>
    </div>
  );
};
