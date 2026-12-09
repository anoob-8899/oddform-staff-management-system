import type {
  DemoAccountId,
  DemoAdminSystemInfo,
  DemoAuthConfig,
  DemoLoginResponse,
  DemoSessionResponse,
  DemoStaffPersonalSnapshot,
  DemoWorkspaceSnapshot,
  HealthResponse,
} from '@oddform/types';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:4000';
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? API_BASE_URL;

const SESSION_STORAGE_KEY = 'oddform_web_demo_token';

export function getStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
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

async function apiRequest<T>(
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
    const message = data.error?.message ?? `Request failed with status ${response.status}`;
    throw new Error(message);
  }
  return data;
}

export const webApi = {
  getHealth: () => apiRequest<HealthResponse>('/api/health'),
  getDemoConfig: () => apiRequest<DemoAuthConfig>('/api/v1/demo/config'),
  login: (email: string, password: string) =>
    apiRequest<DemoLoginResponse>('/api/v1/demo/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  quickLogin: (accountId: DemoAccountId) =>
    apiRequest<DemoLoginResponse>('/api/v1/demo/auth/quick-login', {
      method: 'POST',
      body: { accountId },
    }),
  getMe: (token: string) =>
    apiRequest<DemoSessionResponse>('/api/v1/demo/auth/me', { token }),
  logout: (token: string) =>
    apiRequest<{ loggedOut: boolean }>('/api/v1/demo/auth/logout', {
      method: 'POST',
      token,
    }),
  getWorkspace: (token: string) =>
    apiRequest<DemoWorkspaceSnapshot>('/api/v1/demo/workspace', { token }),
  getAdminSystemInfo: (token: string) =>
    apiRequest<DemoAdminSystemInfo>('/api/v1/demo/admin/system', { token }),
  resetDemoData: (token: string) =>
    apiRequest<DemoWorkspaceSnapshot>('/api/v1/demo/admin/reset', {
      method: 'POST',
      token,
    }),
  getStaffPersonal: (token: string) =>
    apiRequest<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/me', { token }),
};
