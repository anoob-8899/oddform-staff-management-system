import fs from 'node:fs';
import path from 'node:path';
import { app, nativeTheme } from 'electron';
import type { ResolvedTheme, ThemePreference } from '@oddform/types';

interface PersistedPreferences {
  themePreference: ThemePreference;
}

const DEFAULT_PREFERENCES: PersistedPreferences = {
  themePreference: 'system',
};

function getStorePath(): string {
  return path.join(app.getPath('userData'), 'preferences.json');
}

function isValidThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function loadThemePreference(): ThemePreference {
  try {
    const filePath = getStorePath();
    if (!fs.existsSync(filePath)) {
      return DEFAULT_PREFERENCES.themePreference;
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedPreferences>;
    if (isValidThemePreference(parsed.themePreference)) {
      return parsed.themePreference;
    }
    return DEFAULT_PREFERENCES.themePreference;
  } catch {
    return DEFAULT_PREFERENCES.themePreference;
  }
}

export function saveThemePreference(preference: ThemePreference): ThemePreference {
  const safePref: ThemePreference = isValidThemePreference(preference) ? preference : 'system';
  nativeTheme.themeSource = safePref;

  try {
    const filePath = getStorePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload: PersistedPreferences = { themePreference: safePref };
    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');
  } catch {
    // Non-fatal: preference remains active in memory and localStorage
  }

  return safePref;
}

export function getResolvedSystemTheme(): ResolvedTheme {
  return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
}
