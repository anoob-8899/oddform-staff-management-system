import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ApiRequestError,
  DEFAULT_RETRY_INTERVALS_MS,
  DEFAULT_STARTUP_MAX_WAIT_MS,
  DEFAULT_WAKEUP_NOTICE_MS,
  isRetryableStartupError,
  runWithStartupRetry,
} from '../dist/utils/backendStartup.js';

test('startup retry defaults match Render wake-up requirements (90s max, 15s notice)', () => {
  assert.equal(DEFAULT_STARTUP_MAX_WAIT_MS, 90_000);
  assert.equal(DEFAULT_WAKEUP_NOTICE_MS, 15_000);
  assert.ok(DEFAULT_RETRY_INTERVALS_MS.length >= 5);
  assert.ok(DEFAULT_RETRY_INTERVALS_MS[0] < DEFAULT_RETRY_INTERVALS_MS[DEFAULT_RETRY_INTERVALS_MS.length - 1]);
});

test('runWithStartupRetry retries progressively during simulated 60s Render cold start and resolves when backend wakes', async () => {
  let virtualNow = 0;
  const delays: number[] = [];
  let attempts = 0;

  const result = await runWithStartupRetry(
    async () => {
      attempts += 1;
      virtualNow += 5_000; // simulate 5s per failed attempt
      if (attempts < 6) {
        throw new ApiRequestError('Service Unavailable', { status: 503 });
      }
      return { demoMode: true };
    },
    {
      maxWaitMs: 90_000,
      now: () => virtualNow,
      sleep: async (ms) => {
        delays.push(ms);
        virtualNow += ms;
      },
    },
  );

  assert.deepEqual(result, { demoMode: true });
  assert.equal(attempts, 6);
  assert.deepEqual(delays, [2_000, 3_000, 4_000, 5_000, 6_000]);
});

test('runWithStartupRetry throws genuine error after 90s retry window expires', async () => {
  let virtualNow = 0;
  let attempts = 0;

  await assert.rejects(
    () =>
      runWithStartupRetry(
        async () => {
          attempts += 1;
          virtualNow += 10_000;
          throw new ApiRequestError('Unable to reach Oddform centralized backend server.', {
            isNetworkError: true,
          });
        },
        {
          maxWaitMs: 90_000,
          now: () => virtualNow,
          sleep: async (ms) => {
            virtualNow += ms;
          },
        },
      ),
    /Unable to reach Oddform centralized backend server\./,
  );

  assert.ok(attempts >= 5);
  assert.ok(virtualNow >= 90_000);
});

test('isRetryableStartupError fails fast on 4xx client errors while retrying 5xx/408/429/network', () => {
  assert.equal(isRetryableStartupError(new ApiRequestError('Not Found', { status: 404 })), false);
  assert.equal(isRetryableStartupError(new ApiRequestError('Forbidden', { status: 403 })), false);
  assert.equal(isRetryableStartupError(new ApiRequestError('Bad Gateway', { status: 502 })), true);
  assert.equal(isRetryableStartupError(new ApiRequestError('Service Unavailable', { status: 503 })), true);
  assert.equal(isRetryableStartupError(new ApiRequestError('Timeout', { isTimeout: true })), true);
  assert.equal(isRetryableStartupError(new ApiRequestError('Offline', { isNetworkError: true })), true);
});
