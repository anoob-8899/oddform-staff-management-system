import React from 'react';
import { Maximize2, Minimize2, Minus, PanelBottomClose, X } from 'lucide-react';
import { ThemeToggle } from '@oddform/ui';
import type { DesktopWindowAction, DesktopWindowState } from '@oddform/types';

interface TitleBarProps {
  windowState: DesktopWindowState | null;
  onControl: (action: DesktopWindowAction) => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({ windowState, onControl }) => {
  const isMaximized = windowState?.isMaximized ?? false;
  const isCompactDocked = windowState?.isCompactDocked ?? true;

  return (
    <header className="app-drag-region flex items-center justify-between px-4 pt-3 pb-2.5 border-b border-[var(--border-divider)]">
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-medium text-white shrink-0"
          style={{ background: 'var(--accent-gradient)' }}
          aria-hidden="true"
        >
          OF
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-primary)] truncate">
            ODDFORM
          </div>
          <div className="text-[10px] text-[var(--text-secondary)] truncate">
            Staff Workspace
          </div>
        </div>
      </div>

      <div className="app-no-drag flex items-center gap-1.5">
        <ThemeToggle />

        {!isCompactDocked && (
          <button
            type="button"
            onClick={() => onControl('restore-compact')}
            title="Restore compact bottom-right dock"
            aria-label="Restore compact bottom-right dock"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
          >
            <PanelBottomClose className="h-3.5 w-3.5" strokeWidth={1.65} />
          </button>
        )}

        <button
          type="button"
          onClick={() => onControl('minimize')}
          title="Minimize"
          aria-label="Minimize window"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
        >
          <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={() => onControl('toggle-maximize')}
          title={isMaximized ? 'Restore' : 'Expand'}
          aria-label={isMaximized ? 'Restore window' : 'Expand window'}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
        >
          {isMaximized ? (
            <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.65} />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.65} />
          )}
        </button>

        <button
          type="button"
          onClick={() => onControl('close')}
          title="Close"
          aria-label="Close window"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-transparent text-[var(--text-secondary)] hover:text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] transition-colors duration-150 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </header>
  );
};
