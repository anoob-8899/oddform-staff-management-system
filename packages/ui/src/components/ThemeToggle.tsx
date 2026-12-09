import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemePreference } from '@oddform/types';
import { useTheme } from '../theme/ThemeProvider';

export interface ThemeToggleProps {
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '' }) => {
  const { resolvedTheme, toggleLightDark } = useTheme();
  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleLightDark}
      title={isDark ? 'Switch to Silver Frosted Light Mode' : 'Switch to Graphite Smoked Dark Mode'}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className={`app-no-drag inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all duration-200 cursor-pointer ${className}`.trim()}
    >
      {isDark ? (
        <Sun className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
      )}
    </button>
  );
};

export interface ThemeSelectorProps {
  className?: string;
}

const OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}> = [
  { value: 'light', label: 'Light', subtitle: 'Silver Glass', icon: Sun },
  { value: 'dark', label: 'Dark', subtitle: 'Graphite Glass', icon: Moon },
  { value: 'system', label: 'System', subtitle: 'Follow OS', icon: Monitor },
];

export const ThemeSelector: React.FC<ThemeSelectorProps> = ({ className = '' }) => {
  const { preference, setPreference } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Appearance preference"
      className={`grid grid-cols-3 gap-2 ${className}`.trim()}
    >
      {OPTIONS.map((option) => {
        const Icon = option.icon;
        const selected = preference === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setPreference(option.value)}
            className={`flex flex-col items-center justify-center gap-1 rounded-[14px] px-2.5 py-2.5 text-center border transition-all duration-200 cursor-pointer ${
              selected
                ? 'border-[var(--accent-start)] bg-[var(--bg-card-primary)] shadow-sm text-[var(--text-primary)]'
                : 'border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Icon className="h-4 w-4" strokeWidth={1.65} />
            <span className="text-xs font-medium">{option.label}</span>
            <span className="text-[10px] text-[var(--text-secondary)]">{option.subtitle}</span>
          </button>
        );
      })}
    </div>
  );
};
