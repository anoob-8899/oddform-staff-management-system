import { useCallback, useEffect, useRef, useState } from 'react';

export const DEFAULT_STARTUP_MAX_WAIT_MS = 90_000;
export const DEFAULT_WAKEUP_NOTICE_MS = 15_000;
export const DEFAULT_ATTEMPT_TIMEOUT_MS = 15_000;
export const DEFAULT_RETRY_INTERVALS_MS = [2_000, 3_000, 4_000, 5_000, 6_000, 8_000, 10_000] as const;

export interface StartupRetryOptions {
  /** Maximum total duration to keep retrying startup requests (default 90s) */
  maxWaitMs?: number;
  /** Timeout per individual attempt (default 15s) */
  attemptTimeoutMs?: number;
  /** Progressive retry backoff intervals in milliseconds */
  retryIntervalsMs?: readonly number[];
  /** Optional external abort signal to cancel the startup retry loop */
  signal?: AbortSignal;
  /** Injectable clock for deterministic testing */
  now?: () => number;
  /** Injectable sleep for deterministic testing */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Optional callback invoked before each attempt */
  onAttempt?: (info: { attempt: number; elapsedMs: number }) => void;
}

export class ApiRequestError extends Error {
  readonly status?: number;
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;

  constructor(
    message: string,
    options: { status?: number; isNetworkError?: boolean; isTimeout?: boolean } = {},
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = options.status;
    this.isNetworkError = Boolean(options.isNetworkError);
    this.isTimeout = Boolean(options.isTimeout);
  }
}

export function isRetryableStartupError(error: unknown): boolean {
  if (!error) return true;

  if (error instanceof ApiRequestError) {
    if (error.isNetworkError || error.isTimeout) return true;
    if (typeof error.status === 'number') {
      // Retry transient server/gateway/rate-limit/timeout responses, fail fast on client 4xx config errors
      if (error.status === 408 || error.status === 429 || error.status >= 500) {
        return true;
      }
      return false;
    }
    return true;
  }

  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = Number((error as { status?: unknown }).status);
    if (Number.isFinite(status) && status >= 400 && status < 500 && status !== 408 && status !== 429) {
      return false;
    }
  }

  return true;
}

function createAbortError(): Error {
  const err = new Error('Startup connection cancelled');
  err.name = 'AbortError';
  return err;
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
      }
    };

    const onAbort = () => {
      globalThis.clearTimeout(timer);
      cleanup();
      reject(createAbortError());
    };

    const onOnline = () => {
      globalThis.clearTimeout(timer);
      cleanup();
      resolve();
    };

    const timer = globalThis.setTimeout(() => {
      cleanup();
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline, { once: true });
    }
  });
}

/**
 * Retries a read-only startup/configuration request with progressive backoff
 * up to maxWaitMs (default 90 seconds) to gracefully handle cold-starting
 * cloud backends (such as Render free tier) and brief network interruptions.
 *
 * IMPORTANT: Only use for idempotent read-only startup/config/health requests.
 * Never use for customer submissions or other state-changing mutations.
 */
export async function runWithStartupRetry<T>(
  task: (signal: AbortSignal) => Promise<T>,
  options: StartupRetryOptions = {},
): Promise<T> {
  const maxWaitMs = options.maxWaitMs ?? DEFAULT_STARTUP_MAX_WAIT_MS;
  const attemptTimeoutMs = options.attemptTimeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS;
  const retryIntervalsMs = options.retryIntervalsMs ?? DEFAULT_RETRY_INTERVALS_MS;
  const now = options.now ?? (() => Date.now());
  const sleep = options.sleep ?? defaultSleep;
  const outerSignal = options.signal;

  const startedAt = now();
  let attempt = 0;
  let lastError: unknown = new Error('Unable to reach Oddform centralized backend server.');

  while (true) {
    if (outerSignal?.aborted) {
      throw createAbortError();
    }

    attempt += 1;
    const elapsedBeforeAttempt = now() - startedAt;
    options.onAttempt?.({ attempt, elapsedMs: elapsedBeforeAttempt });

    const remainingForAttempt = Math.max(1_000, maxWaitMs - elapsedBeforeAttempt);
    const timeoutMs = Math.min(attemptTimeoutMs, remainingForAttempt);

    const attemptController = new AbortController();
    const onOuterAbort = () => attemptController.abort();
    outerSignal?.addEventListener('abort', onOuterAbort, { once: true });
    const timeoutId = globalThis.setTimeout(() => attemptController.abort(), timeoutMs);

    try {
      const result = await task(attemptController.signal);
      return result;
    } catch (err) {
      lastError = err;

      if (outerSignal?.aborted) {
        throw createAbortError();
      }

      if (!isRetryableStartupError(err)) {
        throw err;
      }

      const elapsedAfterAttempt = now() - startedAt;
      const remainingMs = maxWaitMs - elapsedAfterAttempt;
      if (remainingMs <= 0) {
        throw lastError;
      }

      const intervalIndex = Math.min(attempt - 1, retryIntervalsMs.length - 1);
      const nextDelayMs = Math.min(retryIntervalsMs[intervalIndex] ?? 5_000, remainingMs);
      await sleep(nextDelayMs, outerSignal);
    } finally {
      globalThis.clearTimeout(timeoutId);
      outerSignal?.removeEventListener('abort', onOuterAbort);
    }
  }
}

export type BackendStartupStatus = 'connecting' | 'connected' | 'error';

export interface UseBackendStartupResult<T> {
  status: BackendStartupStatus;
  data: T | null;
  error: string | null;
  isConnecting: boolean;
  isConnected: boolean;
  isExtendedWait: boolean;
  elapsedMs: number;
  retry: () => void;
}

export interface UseBackendStartupOptions {
  /** Key whose change resets and restarts the startup connection loop (e.g. serverUrl) */
  resetKey?: string;
  /** Maximum retry window in milliseconds (default 90s) */
  maxWaitMs?: number;
  /** Elapsed time before displaying the extended startup notice (default 15s) */
  extendedNoticeMs?: number;
  /** Timeout per individual attempt in milliseconds (default 15s) */
  attemptTimeoutMs?: number;
  /** Fallback error message when startup retries are exhausted */
  fallbackErrorMessage?: string;
}

export function useBackendStartup<T>(
  loader: (signal: AbortSignal) => Promise<T>,
  options: UseBackendStartupOptions = {},
): UseBackendStartupResult<T> {
  const {
    resetKey = 'default',
    maxWaitMs = DEFAULT_STARTUP_MAX_WAIT_MS,
    extendedNoticeMs = DEFAULT_WAKEUP_NOTICE_MS,
    attemptTimeoutMs = DEFAULT_ATTEMPT_TIMEOUT_MS,
    fallbackErrorMessage = 'Unable to reach Oddform centralized backend server.',
  } = options;

  const [status, setStatus] = useState<BackendStartupStatus>('connecting');
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [runNonce, setRunNonce] = useState(0);

  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const retry = useCallback(() => {
    setRunNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const startedAt = Date.now();
    let active = true;

    setStatus('connecting');
    setError(null);
    setElapsedMs(0);

    const ticker = globalThis.setInterval(() => {
      if (!active) return;
      setElapsedMs(Date.now() - startedAt);
    }, 500);

    void runWithStartupRetry((signal) => loaderRef.current(signal), {
      maxWaitMs,
      attemptTimeoutMs,
      signal: controller.signal,
    })
      .then((result) => {
        if (!active || controller.signal.aborted) return;
        globalThis.clearInterval(ticker);
        setData(result);
        setError(null);
        setStatus('connected');
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return;
        globalThis.clearInterval(ticker);
        setStatus('error');
        setError(err instanceof Error && err.message ? err.message : fallbackErrorMessage);
      });

    return () => {
      active = false;
      globalThis.clearInterval(ticker);
      controller.abort();
    };
  }, [resetKey, runNonce, maxWaitMs, attemptTimeoutMs, fallbackErrorMessage]);

  // Automatically recover when device/browser regains internet connectivity after an error
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      if (status === 'error') {
        retry();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [status, retry]);

  return {
    status,
    data,
    error,
    isConnecting: status === 'connecting',
    isConnected: status === 'connected',
    isExtendedWait: status === 'connecting' && elapsedMs >= extendedNoticeMs,
    elapsedMs,
    retry,
  };
}
