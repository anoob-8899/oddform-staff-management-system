import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { ApiRequestError } from '@oddform/ui';
import type {
  AnalyticsDashboardResponse,
  CustomerInteractionRecord,
  DemoAccountId,
  DemoAdminSystemInfo,
  DemoAuthConfig,
  DemoLoginResponse,
  DemoSessionResponse,
  DemoStaffPersonalSnapshot,
  DemoWorkspaceSnapshot,
  ExcelExportType,
  HealthResponse,
} from '@oddform/types';

const TOKEN_STORAGE_KEY = 'oddform_mobile_demo_token';
const SERVER_URL_STORAGE_KEY = 'oddform_mobile_server_url';
const REQUEST_TIMEOUT_MS = 15_000;
export const PRODUCTION_BACKEND_URL = 'https://oddform-staff-server.onrender.com';

function isLocalOrLanUrl(raw: string): boolean {
  try {
    const hostname = new URL(normalizeServerUrl(raw)).hostname.toLowerCase();
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname === '::1' ||
      hostname === '10.0.2.2' ||
      hostname.endsWith('.local') ||
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(hostname)
    );
  } catch {
    return false;
  }
}

export function getDefaultServerUrl(): string {
  const envUrl = (
    (import.meta.env.VITE_API_URL as string | undefined) ||
    (import.meta.env.VITE_API_BASE_URL as string | undefined)
  )?.trim();
  if (envUrl && isValidServerUrl(envUrl)) {
    if (!import.meta.env.PROD || !isLocalOrLanUrl(envUrl)) {
      return normalizeServerUrl(envUrl);
    }
  }
  return PRODUCTION_BACKEND_URL;
}

export function normalizeServerUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export function isValidServerUrl(raw: string): boolean {
  try {
    const parsed = new URL(normalizeServerUrl(raw));
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getConfiguredServerUrl(): string {
  try {
    const saved = window.localStorage.getItem(SERVER_URL_STORAGE_KEY);
    if (saved && isValidServerUrl(saved)) {
      if (import.meta.env.PROD && isLocalOrLanUrl(saved)) {
        window.localStorage.removeItem(SERVER_URL_STORAGE_KEY);
      } else {
        return normalizeServerUrl(saved);
      }
    }
  } catch {
    // Ignore storage errors
  }
  return getDefaultServerUrl();
}

export function setConfiguredServerUrl(url: string): string {
  const normalized = normalizeServerUrl(url);
  if (!isValidServerUrl(normalized)) {
    throw new Error('Enter a valid http:// or https:// backend server URL.');
  }
  try {
    window.localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

export function getStoredMobileToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredMobileToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

export interface MobileCompletePayload {
  visitPurpose?: string;
  serviceOutcome: string;
  purchaseAmount?: number | null;
  unsuccessfulSaleReason?: string | null;
  followUpRequired?: boolean;
  followUpDate?: string | null;
  remarks?: string;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return window.btoa(binary);
}

async function mobileRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    baseUrlOverride?: string;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const baseUrl = options.baseUrlOverride
    ? normalizeServerUrl(options.baseUrlOverride)
    : getConfiguredServerUrl();

  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onExternalAbort, { once: true });
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiRequestError(
        `Connection timed out reaching ${baseUrl}. Check network and server URL.`,
        { isTimeout: true, isNetworkError: true },
      );
    }
    throw new ApiRequestError(
      `Unable to reach Oddform backend at ${baseUrl}. Verify Wi-Fi/network and Server URL.`,
      { isNetworkError: true },
    );
  } finally {
    window.clearTimeout(timeout);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }

  const data = (await response.json().catch(() => ({}))) as T & ApiErrorPayload;
  if (!response.ok) {
    throw new ApiRequestError(data.error?.message ?? `Request failed with status ${response.status}`, {
      status: response.status,
    });
  }
  return data;
}

export const mobileApi = {
  getHealth: (baseUrlOverride?: string, signal?: AbortSignal) =>
    mobileRequest<HealthResponse>('/api/health', { baseUrlOverride, signal }),
  getDemoConfig: (baseUrlOverride?: string, signal?: AbortSignal) =>
    mobileRequest<DemoAuthConfig>('/api/v1/demo/config', { baseUrlOverride, signal }),
  login: (email: string, password: string) =>
    mobileRequest<DemoLoginResponse>('/api/v1/demo/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  quickLogin: (accountId: DemoAccountId) =>
    mobileRequest<DemoLoginResponse>('/api/v1/demo/auth/quick-login', {
      method: 'POST',
      body: { accountId },
    }),
  getMe: (token: string, signal?: AbortSignal) =>
    mobileRequest<DemoSessionResponse>('/api/v1/demo/auth/me', { token, signal }),
  logout: (token: string) =>
    mobileRequest<{ loggedOut: boolean }>('/api/v1/demo/auth/logout', {
      method: 'POST',
      token,
    }),
  getWorkspace: (token: string) =>
    mobileRequest<DemoWorkspaceSnapshot>('/api/v1/demo/workspace', { token }),
  getAnalytics: (token: string, datePreset = 'last_30_days') =>
    mobileRequest<AnalyticsDashboardResponse>(
      `/api/v1/demo/analytics?datePreset=${encodeURIComponent(datePreset)}`,
      { token },
    ),
  getAdminSystemInfo: (token: string) =>
    mobileRequest<DemoAdminSystemInfo>('/api/v1/demo/admin/system', { token }),
  resetDemoData: (token: string) =>
    mobileRequest<DemoWorkspaceSnapshot>('/api/v1/demo/admin/reset', {
      method: 'POST',
      token,
    }),
  getStaffSnapshot: (token: string) =>
    mobileRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/me', { token }),
  registerArrival: (token: string, visitPurpose: string) =>
    mobileRequest<CustomerInteractionRecord>('/api/v1/demo/staff/arrival', {
      method: 'POST',
      token,
      body: { visitPurpose },
    }),
  startCustomerSession: (token: string, options?: { visitId?: string; visitPurpose?: string }) =>
    mobileRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/session/start', {
      method: 'POST',
      token,
      body: options ?? {},
    }),
  updateSessionPurpose: (token: string, visitPurpose: string) =>
    mobileRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/session/purpose', {
      method: 'PATCH',
      token,
      body: { visitPurpose },
    }),
  completeCustomerSession: (token: string, payload?: MobileCompletePayload) =>
    mobileRequest<{
      snapshot: DemoStaffPersonalSnapshot;
      completedSession: {
        visitId: string;
        tokenNumber: string;
        durationSeconds: number;
        outcome: string | null;
        purchaseAmount: number | null;
      };
    }>('/api/v1/demo/staff/session/complete', {
      method: 'POST',
      token,
      body: payload ?? {},
    }),
  updateAvailability: (token: string, availability: 'AVAILABLE' | 'AWAY') =>
    mobileRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/status', {
      method: 'PATCH',
      token,
      body: { availability },
    }),
  downloadExcelReport: async (
    token: string,
    exportType: ExcelExportType,
    datePreset = 'last_30_days',
  ): Promise<{ filename: string; sharedNative: boolean }> => {
    const baseUrl = getConfiguredServerUrl();
    const response = await fetch(
      `${baseUrl}/api/v1/demo/exports/excel?type=${encodeURIComponent(exportType)}&datePreset=${encodeURIComponent(datePreset)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (!response.ok) {
      throw new Error(`Excel export failed (HTTP ${response.status})`);
    }
    const filename =
      response.headers.get('X-Export-Filename') ??
      `Oddform_Report_${new Date().toISOString().slice(0, 10)}.xlsx`;
    const arrayBuffer = await response.arrayBuffer();

    if (Capacitor.isNativePlatform()) {
      // Save to app Cache (requires zero legacy storage permissions) and invoke Android native Share/Open/Save sheet
      const base64Data = arrayBufferToBase64(arrayBuffer);
      const saved = await Filesystem.writeFile({
        path: filename,
        data: base64Data,
        directory: Directory.Cache,
      });
      await Share.share({
        title: filename,
        text: `Oddform Excel Report (${filename})`,
        url: saved.uri,
        dialogTitle: 'Open or Save Oddform Excel Report',
      });
      return { filename, sharedNative: true };
    }

    // Web browser fallback
    const blob = new Blob([arrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    return { filename, sharedNative: false };
  },
};
