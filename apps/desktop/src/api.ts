import type {
  DemoAccountId,
  DemoAuthConfig,
  DemoLoginResponse,
  DemoSessionResponse,
  DemoStaffPersonalSnapshot,
  HealthResponse,
} from '@oddform/types';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:4000';
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? API_BASE_URL;

const SESSION_STORAGE_KEY = 'oddform_desktop_demo_token';

/**
 * Per-window isolated session storage so two simultaneously opened desktop
 * instances (Staff 01 and Staff 02) never share or overwrite each other's session.
 */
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

async function desktopRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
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
    });
  } catch {
    throw new Error('Unable to reach Oddform centralized backend server.');
  }

  const data = (await response.json().catch(() => ({}))) as T & ApiErrorPayload;
  if (!response.ok) {
    throw new Error(data.error?.message ?? `Request failed with status ${response.status}`);
  }
  return data;
}

export const desktopApi = {
  getHealth: () => desktopRequest<HealthResponse>('/api/health'),
  getDemoConfig: () => desktopRequest<DemoAuthConfig>('/api/v1/demo/config'),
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
  getMe: (token: string) =>
    desktopRequest<DemoSessionResponse>('/api/v1/demo/auth/me', { token }),
  logout: (token: string) =>
    desktopRequest<{ loggedOut: boolean }>('/api/v1/demo/auth/logout', {
      method: 'POST',
      token,
    }),
  getStaffSnapshot: (token: string) =>
    desktopRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/me', { token }),
  startCustomerSession: (token: string) =>
    desktopRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/session/start', {
      method: 'POST',
      token,
    }),
  completeCustomerSession: (token: string) =>
    desktopRequest<{
      snapshot: DemoStaffPersonalSnapshot;
      completedSession: { tokenNumber: string; durationSeconds: number };
    }>('/api/v1/demo/staff/session/complete', {
      method: 'POST',
      token,
    }),
  updateAvailability: (token: string, availability: 'AVAILABLE' | 'AWAY') =>
    desktopRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/status', {
      method: 'PATCH',
      token,
      body: { availability },
    }),
};
