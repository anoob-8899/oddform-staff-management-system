import { ApiRequestError } from '@oddform/ui';
import type {
  CustomerInteractionRecord,
  DemoAccountId,
  DemoAuthConfig,
  DemoLoginResponse,
  DemoSessionResponse,
  DemoStaffPersonalSnapshot,
  HealthResponse,
} from '@oddform/types';

const PRODUCTION_BACKEND_URL = 'https://oddform-staff-server.onrender.com';
const PRODUCTION_ADMIN_PORTAL_URL = 'https://oddform-staff-management-system.vercel.app';

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

function isLocalOrLanUrl(raw: string): boolean {
  try {
    const hostname = new URL(normalizeBaseUrl(raw)).hostname.toLowerCase();
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname === '::1' ||
      hostname.endsWith('.local') ||
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(hostname)
    );
  } catch {
    return false;
  }
}

function resolveProductionSafeUrl(envCandidate: string | undefined, prodFallback: string, devFallback: string): string {
  const trimmed = envCandidate?.trim();
  if (trimmed) {
    if (!import.meta.env.PROD || !isLocalOrLanUrl(trimmed)) {
      return normalizeBaseUrl(trimmed);
    }
  }
  return import.meta.env.PROD ? prodFallback : devFallback;
}

export const API_BASE_URL = resolveProductionSafeUrl(
  (import.meta.env.VITE_API_URL as string | undefined) ||
    (import.meta.env.VITE_API_BASE_URL as string | undefined),
  PRODUCTION_BACKEND_URL,
  PRODUCTION_BACKEND_URL,
);
export const SOCKET_URL = resolveProductionSafeUrl(
  import.meta.env.VITE_SOCKET_URL as string | undefined,
  API_BASE_URL,
  API_BASE_URL,
);
export const ADMIN_PORTAL_URL = resolveProductionSafeUrl(
  import.meta.env.VITE_ADMIN_PORTAL_URL as string | undefined,
  PRODUCTION_ADMIN_PORTAL_URL,
  PRODUCTION_ADMIN_PORTAL_URL,
);

const SESSION_STORAGE_KEY = 'oddform_desktop_demo_token';

export function getDesktopStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setDesktopStoredToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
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

export interface DesktopCompletePayload {
  visitPurpose?: string;
  serviceOutcome: string;
  purchaseAmount?: number | null;
  unsuccessfulSaleReason?: string | null;
  followUpRequired?: boolean;
  followUpDate?: string | null;
  remarks?: string;
}

async function desktopRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiRequestError('Connection to Oddform backend timed out.', {
        isTimeout: true,
        isNetworkError: true,
      });
    }
    throw new ApiRequestError('Unable to reach Oddform centralized backend server.', {
      isNetworkError: true,
    });
  }

  const data = (await response.json().catch(() => ({}))) as T & ApiErrorPayload;
  if (!response.ok) {
    throw new ApiRequestError(data.error?.message ?? `Request failed with status ${response.status}`, {
      status: response.status,
    });
  }
  return data;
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

export const desktopApi = {
  getHealth: (signal?: AbortSignal) => desktopRequest<HealthResponse>('/api/health', { signal }),
  getDemoConfig: (signal?: AbortSignal) =>
    desktopRequest<DemoAuthConfig>('/api/v1/demo/config', { signal }),
  login: (email: string, password: string) =>
    desktopRequest<DemoLoginResponse>('/api/v1/demo/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  quickLogin: (accountId: DemoAccountId) =>
    desktopRequest<DemoLoginResponse>('/api/v1/demo/auth/quick-login', {
      method: 'POST',
      body: { accountId },
    }),
  getMe: (token: string, signal?: AbortSignal) =>
    desktopRequest<DemoSessionResponse>('/api/v1/demo/auth/me', { token, signal }),
  logout: (token: string) =>
    desktopRequest<{ loggedOut: boolean }>('/api/v1/demo/auth/logout', {
      method: 'POST',
      token,
    }),
  getStaffSnapshot: (token: string) =>
    desktopRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/me', { token }),
  registerArrival: (token: string, visitPurpose: string) =>
    desktopRequest<CustomerInteractionRecord>('/api/v1/demo/staff/arrival', {
      method: 'POST',
      token,
      body: { visitPurpose },
    }),
  startCustomerSession: (token: string, options?: { visitId?: string; visitPurpose?: string }) =>
    desktopRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/session/start', {
      method: 'POST',
      token,
      body: options ?? {},
    }),
  updateSessionPurpose: (token: string, visitPurpose: string) =>
    desktopRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/session/purpose', {
      method: 'PATCH',
      token,
      body: { visitPurpose },
    }),
  completeCustomerSession: (token: string, payload?: DesktopCompletePayload) =>
    desktopRequest<{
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
    desktopRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/status', {
      method: 'PATCH',
      token,
      body: { availability },
    }),
  exportPersonalExcel: async (token: string): Promise<{ saved: boolean; filename: string; filePath?: string }> => {
    const response = await fetch(`${API_BASE_URL}/api/v1/demo/exports/excel?type=staff&datePreset=last_30_days`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      throw new Error(`Excel export failed (HTTP ${response.status})`);
    }
    const filename =
      response.headers.get('X-Export-Filename') ??
      `Oddform_Staff_Performance_${new Date().toISOString().slice(0, 10)}.xlsx`;
    const arrayBuffer = await response.arrayBuffer();

    const bridge = window.oddformDesktop;
    if (bridge?.files?.saveExcel) {
      const base64 = arrayBufferToBase64(arrayBuffer);
      const res = await bridge.files.saveExcel(filename, base64);
      return { saved: res.saved, filename, filePath: res.filePath };
    }

    // Browser preview fallback
    const blob = new Blob([arrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    return { saved: true, filename };
  },
};
