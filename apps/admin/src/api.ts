import { ApiRequestError } from '@oddform/ui';
import type {
  AnalyticsDashboardResponse,
  AnalyticsFilterParams,
  CustomerInteractionRecord,
  DemoAccountId,
  DemoAdminSystemInfo,
  DemoAuthConfig,
  DemoCategoryConfig,
  DemoLoginResponse,
  DemoSessionResponse,
  DemoStaffPersonalSnapshot,
  DemoWorkspaceSnapshot,
  ExcelExportType,
  HealthResponse,
  PaginatedInteractionsResponse,
} from '@oddform/types';

const PRODUCTION_BACKEND_URL = 'https://oddform-staff-server.onrender.com';

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export const API_BASE_URL = normalizeBaseUrl(
  import.meta.env.VITE_API_URL ||
    import.meta.env.VITE_API_BASE_URL ||
    (import.meta.env.PROD ? PRODUCTION_BACKEND_URL : 'http://127.0.0.1:4000'),
);
export const SOCKET_URL = normalizeBaseUrl(
  import.meta.env.VITE_SOCKET_URL || API_BASE_URL,
);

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

export function buildFilterQueryString(
  filters: AnalyticsFilterParams,
  extra?: Record<string, string | number | undefined>,
): string {
  const params = new URLSearchParams();
  const entries: Array<[string, string | number | undefined]> = [
    ['datePreset', filters.datePreset],
    ['startDate', filters.startDate],
    ['endDate', filters.endDate],
    ['staffId', filters.staffId],
    ['counterId', filters.counterId],
    ['visitPurpose', filters.visitPurpose],
    ['serviceOutcome', filters.serviceOutcome],
    ['purchaseStatus', filters.purchaseStatus],
    ['followUpStatus', filters.followUpStatus],
    ['status', filters.status],
    ['minWaitSeconds', filters.minWaitSeconds],
    ['maxWaitSeconds', filters.maxWaitSeconds],
    ['minServiceSeconds', filters.minServiceSeconds],
    ['maxServiceSeconds', filters.maxServiceSeconds],
    ['minAmount', filters.minAmount],
    ['maxAmount', filters.maxAmount],
    ['search', filters.search],
    ...Object.entries(extra ?? {}),
  ];
  for (const [key, val] of entries) {
    if (val !== undefined && val !== '' && val !== 'all') {
      params.set(key, String(val));
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

async function apiRequest<T>(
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
    const message = data.error?.message ?? `Request failed with status ${response.status}`;
    throw new ApiRequestError(message, { status: response.status });
  }
  return data;
}

export const webApi = {
  getHealth: (signal?: AbortSignal) => apiRequest<HealthResponse>('/api/health', { signal }),
  getDemoConfig: (signal?: AbortSignal) =>
    apiRequest<DemoAuthConfig>('/api/v1/demo/config', { signal }),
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
  getMe: (token: string, signal?: AbortSignal) =>
    apiRequest<DemoSessionResponse>('/api/v1/demo/auth/me', { token, signal }),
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
  getCategories: (token: string) =>
    apiRequest<DemoCategoryConfig>('/api/v1/demo/categories', { token }),
  updateCategories: (token: string, config: DemoCategoryConfig) =>
    apiRequest<DemoCategoryConfig>('/api/v1/demo/admin/categories', {
      method: 'PUT',
      token,
      body: config,
    }),
  registerArrival: (token: string, visitPurpose: string, preferredCounterId?: string) =>
    apiRequest<CustomerInteractionRecord>('/api/v1/demo/staff/arrival', {
      method: 'POST',
      token,
      body: { visitPurpose, preferredCounterId },
    }),
  cancelArrival: (token: string, visitId: string, reason: 'CUSTOMER_LEFT' | 'CANCELLED' = 'CUSTOMER_LEFT') =>
    apiRequest<CustomerInteractionRecord>(`/api/v1/demo/staff/arrival/${encodeURIComponent(visitId)}/cancel`, {
      method: 'POST',
      token,
      body: { reason },
    }),
  updateFollowUp: (token: string, visitId: string, followUpCompleted: boolean, remarks?: string) =>
    apiRequest<CustomerInteractionRecord>(`/api/v1/demo/interactions/${encodeURIComponent(visitId)}/follow-up`, {
      method: 'PATCH',
      token,
      body: { followUpCompleted, remarks },
    }),
  getInteractions: (
    token: string,
    filters: AnalyticsFilterParams,
    paging: { page: number; pageSize: number; sortBy: string; sortDir: 'asc' | 'desc' },
  ) =>
    apiRequest<PaginatedInteractionsResponse>(
      `/api/v1/demo/interactions${buildFilterQueryString(filters, paging)}`,
      { token },
    ),
  getAnalytics: (token: string, filters: AnalyticsFilterParams) =>
    apiRequest<AnalyticsDashboardResponse>(
      `/api/v1/demo/analytics${buildFilterQueryString(filters)}`,
      { token },
    ),
  downloadExcelReport: async (
    token: string,
    exportType: ExcelExportType,
    filters: AnalyticsFilterParams,
  ): Promise<{ filename: string; recordCount: number }> => {
    const qs = buildFilterQueryString(filters, { type: exportType });
    const response = await fetch(`${API_BASE_URL}/api/v1/demo/exports/excel${qs}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) {
      const errData = (await response.json().catch(() => ({}))) as ApiErrorPayload;
      throw new Error(errData.error?.message ?? `Excel export failed (HTTP ${response.status})`);
    }
    const blob = await response.blob();
    const headerName = response.headers.get('X-Export-Filename');
    const filename = headerName || `Oddform_Report_${new Date().toISOString().slice(0, 10)}.xlsx`;
    const recordCount = Number(response.headers.get('X-Export-Record-Count') ?? '0');

    const objectUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(objectUrl);

    return { filename, recordCount };
  },
};
