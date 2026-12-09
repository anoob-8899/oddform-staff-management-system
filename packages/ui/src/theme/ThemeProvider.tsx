import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ResolvedTheme, ThemePreference } from '@oddform/types';

export interface ThemeStorageAdapter {
  getPreference: () => Promise<ThemePreference> | ThemePreference;
  setPreference: (preference: ThemePreference) => Promise<void> | void;
  getSystemTheme?: () => Promise<ResolvedTheme> | ResolvedTheme;
  onSystemThemeChange?: (listener: (theme: ResolvedTheme) => void) => () => void;
}

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
  toggleLightDark: () => void;
}

const STORAGE_KEY = 'oddform.theme.preference';

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readBrowserSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readLocalStoragePreference(): ThemePreference {
  if (typeof window === 'undefined') {
    return 'system';
  }
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === 'light' || saved === 'dark' || saved === 'system') {
    return saved;
  }
  return 'system';
}

function applyThemeToDocument(theme: ResolvedTheme): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export interface ThemeProviderProps {
  children: React.ReactNode;
  adapter?: ThemeStorageAdapter;
  initialPreference?: ThemePreference;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  adapter,
  initialPreference,
}) => {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    if (initialPreference) return initialPreference;
    return readLocalStoragePreference();
  });

  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => readBrowserSystemTheme());

  // Hydrate persisted preference & native system theme on mount
  useEffect(() => {
    let active = true;

    async function hydrate() {
      if (adapter) {
        try {
          const stored = await adapter.getPreference();
          if (active && (stored === 'light' || stored === 'dark' || stored === 'system')) {
            setPreferenceState(stored);
            window.localStorage.setItem(STORAGE_KEY, stored);
          }
          if (adapter.getSystemTheme) {
            const nativeSystem = await adapter.getSystemTheme();
            if (active && (nativeSystem === 'light' || nativeSystem === 'dark')) {
              setSystemTheme(nativeSystem);
            }
          }
        } catch {
          // Graceful fallback to localStorage / browser media query
        }
      }
    }

    void hydrate();

    return () => {
      active = false;
    };
  }, [adapter]);

  // Listen for OS theme changes
  useEffect(() => {
    const cleanups: Array<() => void> = [];

    if (typeof window !== 'undefined' && window.matchMedia) {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      const handleMediaChange = (event: MediaQueryListEvent) => {
        setSystemTheme(event.matches ? 'dark' : 'light');
      };
      mql.addEventListener('change', handleMediaChange);
      cleanups.push(() => mql.removeEventListener('change', handleMediaChange));
    }

    if (adapter?.onSystemThemeChange) {
      const unsub = adapter.onSystemThemeChange((nextTheme) => {
        setSystemTheme(nextTheme);
      });
      cleanups.push(unsub);
    }

    return () => {
      for (const cleanup of cleanups) {
        cleanup();
      }
    };
  }, [adapter]);

  const resolvedTheme: ResolvedTheme = preference === 'system' ? systemTheme : preference;

  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      setPreferenceState(next);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(STORAGE_KEY, next);
      }
      if (adapter) {
        void Promise.resolve(adapter.setPreference(next)).catch(() => {
          // Non-fatal persistence error; localStorage already updated
        });
      }
    },
    [adapter],
  );

  const toggleLightDark = useCallback(() => {
    setPreference(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setPreference]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedTheme,
      setPreference,
      toggleLightDark,
    }),
    [preference, resolvedTheme, setPreference, toggleLightDark],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
