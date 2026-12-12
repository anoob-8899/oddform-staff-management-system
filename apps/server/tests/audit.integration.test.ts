import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import ExcelJS from 'exceljs';
import { io as createSocketClient, type Socket } from 'socket.io-client';
import type {
  AnalyticsDashboardResponse,
  CustomerInteractionRecord,
  DemoAdminSystemInfo,
  DemoLoginResponse,
  DemoStaffPersonalSnapshot,
  DemoWorkspaceSnapshot,
  PaginatedInteractionsResponse,
  RealtimeClientToServerEvents,
  RealtimeServerToClientEvents,
} from '@oddform/types';

// Ensure DEMO_MODE is active for isolated integration testing (never touches production DB)
process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'true';

const { createApp } = await import('../src/app.js');
const { createRealtimeServer } = await import('../src/realtime/socket.js');
const { demoStore, getBusinessDateIST } = await import('../src/demo/demoStore.js');

type TypedSocket = Socket<RealtimeServerToClientEvents, RealtimeClientToServerEvents>;

let httpServer: http.Server;
let baseUrl: string;
let realtime: ReturnType<typeof createRealtimeServer>;

async function apiFetch<T>(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    origin?: string;
  } = {},
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.origin) {
    headers.Origin = options.origin;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
}

function connectSocket(token: string): Promise<TypedSocket> {
  return new Promise((resolve, reject) => {
    const socket: TypedSocket = createSocketClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Socket connection timed out'));
    }, 5000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      socket.disconnect();
      reject(err);
    });
  });
}

function waitForEvent<T>(socket: TypedSocket, event: keyof RealtimeServerToClientEvents): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket event: ${String(event)}`));
    }, 5000);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (socket as any).once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

before(async () => {
  const app = createApp({
    getConnectedClients: () => realtime.getConnectedClients(),
    broadcastStateUpdate: (ids) => realtime.broadcastStateUpdate(ids),
    broadcastInteractionUpdate: (eventType, rec) =>
      realtime.broadcastInteractionUpdate(eventType, rec),
    disconnectSessionToken: (token, reason) => realtime.disconnectSessionToken(token, reason),
  });
  httpServer = http.createServer(app);
  realtime = createRealtimeServer(httpServer);

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = httpServer.address();
  assert(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  demoStore.setClockForTesting(null);
  realtime.io.close();
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
});

describe('Oddform Backend, Analytics, Real-time Sync & Excel Export QA Suite', () => {
  it('enforces CORS policy (allows Electron & Capacitor mobile, returns 403 for disallowed origin)', async () => {
    const allowedMobile = await apiFetch('/api/health', { origin: 'https://localhost' });
    assert.equal(allowedMobile.status, 200);

    const allowedCapacitor = await apiFetch('/api/health', { origin: 'capacitor://localhost' });
    assert.equal(allowedCapacitor.status, 200);

    const disallowed = await apiFetch<{ error: { code: string } }>('/api/health', {
      origin: 'https://evil.example.com',
    });
    assert.equal(disallowed.status, 403);
    assert.equal(disallowed.data.error.code, 'CORS_ORIGIN_NOT_ALLOWED');
  });

  it('authenticates all 4 demo accounts via username + password and enforces RBAC', async () => {
    const unauth = await apiFetch('/api/v1/demo/workspace');
    assert.equal(unauth.status, 401);

    const badLogin = await apiFetch('/api/v1/demo/auth/login', {
      method: 'POST',
      body: { email: 'admin', password: 'wrong-password' },
    });
    assert.equal(badLogin.status, 401);

    const adminLogin = await apiFetch<DemoLoginResponse>('/api/v1/demo/auth/login', {
      method: 'POST',
      body: { email: 'admin', password: 'Admin@123' },
    });
    const managerLogin = await apiFetch<DemoLoginResponse>('/api/v1/demo/auth/login', {
      method: 'POST',
      body: { email: 'manager', password: 'Manager@123' },
    });
    const staff1Login = await apiFetch<DemoLoginResponse>('/api/v1/demo/auth/login', {
      method: 'POST',
      body: { email: 'staff1', password: 'Staff@123' },
    });
    const staff2Login = await apiFetch<DemoLoginResponse>('/api/v1/demo/auth/login', {
      method: 'POST',
      body: { email: 'staff2', password: 'Staff@123' },
    });

    assert.equal(adminLogin.status, 200);
    assert.equal(managerLogin.status, 200);
    assert.equal(staff1Login.status, 200);
    assert.equal(staff2Login.status, 200);
    assert.equal(staff1Login.data.user.name, 'Anu');
    assert.equal(staff1Login.data.user.assignedCounterLabel, 'Counter 01');
    assert.equal(staff2Login.data.user.name, 'Joel');
    assert.equal(staff2Login.data.user.assignedCounterLabel, 'Counter 02');

    // RBAC checks
    assert.equal((await apiFetch('/api/v1/demo/workspace', { token: staff1Login.data.token })).status, 403);
    assert.equal((await apiFetch('/api/v1/demo/admin/system', { token: staff1Login.data.token })).status, 403);
    assert.equal((await apiFetch('/api/v1/demo/admin/reset', { method: 'POST', token: staff1Login.data.token })).status, 403);
    assert.equal((await apiFetch('/api/v1/demo/staff/demo-staff-02', { token: staff1Login.data.token })).status, 403);
    assert.equal((await apiFetch('/api/v1/demo/staff/demo-staff-01', { token: staff1Login.data.token })).status, 200);

    // Manager can read workspace/analytics/interactions, cannot access admin system/reset/categories
    assert.equal((await apiFetch('/api/v1/demo/workspace', { token: managerLogin.data.token })).status, 200);
    assert.equal((await apiFetch('/api/v1/demo/analytics', { token: managerLogin.data.token })).status, 200);
    assert.equal((await apiFetch('/api/v1/demo/admin/system', { token: managerLogin.data.token })).status, 403);
    assert.equal((await apiFetch('/api/v1/demo/admin/reset', { method: 'POST', token: managerLogin.data.token })).status, 403);
    assert.equal((await apiFetch('/api/v1/demo/admin/categories', { method: 'PUT', token: managerLogin.data.token, body: { visitPurposes: ['A'], serviceOutcomes: ['B'], unsuccessfulSaleReasons: ['C'] } })).status, 403);

    // Staff cannot export complete company report (403)
    const staffCompleteExport = await fetch(`${baseUrl}/api/v1/demo/exports/excel?type=complete`, {
      headers: { Authorization: `Bearer ${staff1Login.data.token}` },
    });
    assert.equal(staffCompleteExport.status, 403);

    // Cleanup
    for (const login of [adminLogin, managerLogin, staff1Login, staff2Login]) {
      await apiFetch('/api/v1/demo/auth/logout', { method: 'POST', token: login.data.token });
    }
  });

  it('validates 30-day deterministic dataset integrity (600-900 records, no overlaps, no negative/future durations)', async () => {
    const adminLogin = (
      await apiFetch<DemoLoginResponse>('/api/v1/demo/auth/quick-login', {
        method: 'POST',
        body: { accountId: 'demo-admin' },
      })
    ).data;

    await apiFetch('/api/v1/demo/admin/reset', { method: 'POST', token: adminLogin.token });

    const analyticsRes = await apiFetch<AnalyticsDashboardResponse>(
      '/api/v1/demo/analytics?datePreset=last_30_days',
      { token: adminLogin.token },
    );
    assert.equal(analyticsRes.status, 200);
    const totalRecords = analyticsRes.data.totalMatchingRecords;
    assert(
      totalRecords >= 600 && totalRecords <= 900,
      `Expected 600-900 seeded records, got ${totalRecords}`,
    );

    // Inspect all records for integrity invariants
    const { records } = demoStore.getFilteredInteractionsForExport({ datePreset: 'all' });
    const nowMs = Date.now() + 5000;
    const byStaff = new Map<string, Array<{ start: number; end: number }>>();

    for (const r of records) {
      if (r.waitingDurationSeconds !== null) {
        assert(r.waitingDurationSeconds >= 0, `Negative wait duration on ${r.visitId}`);
      }
      if (r.serviceDurationSeconds !== null) {
        assert(r.serviceDurationSeconds > 0, `Non-positive service duration on ${r.visitId}`);
      }
      if (r.serviceEndTime) {
        assert(
          new Date(r.serviceEndTime).getTime() <= nowMs,
          `Future completed session on ${r.visitId}`,
        );
      }
      if (r.staffId && r.serviceStartTime && r.serviceEndTime) {
        const list = byStaff.get(r.staffId) ?? [];
        list.push({
          start: new Date(r.serviceStartTime).getTime(),
          end: new Date(r.serviceEndTime).getTime(),
        });
        byStaff.set(r.staffId, list);
      }
    }

    // Verify zero overlapping sessions for any staff member
    for (const [staffId, intervals] of byStaff.entries()) {
      intervals.sort((a, b) => a.start - b.start);
      for (let i = 1; i < intervals.length; i += 1) {
        assert(
          intervals[i]!.start >= intervals[i - 1]!.end,
          `Overlapping session detected for ${staffId}`,
        );
      }
    }

    // Deterministic reset yields identical count
    await apiFetch('/api/v1/demo/admin/reset', { method: 'POST', token: adminLogin.token });
    const afterSecondReset = await apiFetch<AnalyticsDashboardResponse>(
      '/api/v1/demo/analytics?datePreset=last_30_days',
      { token: adminLogin.token },
    );
    assert.equal(afterSecondReset.data.totalMatchingRecords, totalRecords);

    await apiFetch('/api/v1/demo/auth/logout', { method: 'POST', token: adminLogin.token });
  });

  it('executes full arrival -> attend -> complete workflow with real-time Socket.IO sync and Excel verification', async () => {
    const adminLogin = (
      await apiFetch<DemoLoginResponse>('/api/v1/demo/auth/quick-login', {
        method: 'POST',
        body: { accountId: 'demo-admin' },
      })
    ).data;
    const managerLogin = (
      await apiFetch<DemoLoginResponse>('/api/v1/demo/auth/quick-login', {
        method: 'POST',
        body: { accountId: 'demo-manager' },
      })
    ).data;
    const staff1Login = (
      await apiFetch<DemoLoginResponse>('/api/v1/demo/auth/quick-login', {
        method: 'POST',
        body: { accountId: 'demo-staff-01' },
      })
    ).data;
    const staff2Login = (
      await apiFetch<DemoLoginResponse>('/api/v1/demo/auth/quick-login', {
        method: 'POST',
        body: { accountId: 'demo-staff-02' },
      })
    ).data;

    await apiFetch('/api/v1/demo/admin/reset', { method: 'POST', token: adminLogin.token });

    const baselineAnalytics = (
      await apiFetch<AnalyticsDashboardResponse>('/api/v1/demo/analytics?datePreset=last_30_days', {
        token: adminLogin.token,
      })
    ).data;

    const [adminSocket, managerSocket] = await Promise.all([
      connectSocket(adminLogin.token),
      connectSocket(managerLogin.token),
    ]);

    try {
      // 1. Register arrival (creates WAITING record with arrivalTime)
      const arrivalRes = await apiFetch<CustomerInteractionRecord>('/api/v1/demo/staff/arrival', {
        method: 'POST',
        token: staff1Login.token,
        body: { visitPurpose: 'Product Purchase' },
      });
      assert.equal(arrivalRes.status, 201);
      assert.equal(arrivalRes.data.status, 'WAITING');
      assert(arrivalRes.data.arrivalTime);

      // 2. Staff 1 (Anu) attends that waiting customer -> real-time broadcast to Admin & Manager
      const adminInteractionEvent = waitForEvent<{ eventType: string; record?: CustomerInteractionRecord }>(
        adminSocket,
        'demo:interaction-updated',
      );
      const managerStateEvent = waitForEvent<DemoWorkspaceSnapshot>(
        managerSocket,
        'demo:state-updated',
      );

      const startRes = await apiFetch<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/session/start', {
        method: 'POST',
        token: staff1Login.token,
        body: { visitId: arrivalRes.data.visitId },
      });
      assert.equal(startRes.status, 200);
      assert.equal(startRes.data.staff.availability, 'BUSY');

      const [intPayload, mgrSnap] = await Promise.all([adminInteractionEvent, managerStateEvent]);
      assert.equal(intPayload.record?.visitId, arrivalRes.data.visitId);
      assert.equal(intPayload.record?.status, 'ATTENDING');
      assert(intPayload.record?.waitingDurationSeconds !== null);
      assert.equal(mgrSnap.summary.activeSessionsCount, 1);

      // 3. Duplicate start while BUSY rejected (409)
      const dupStart = await apiFetch<{ error: { code: string } }>('/api/v1/demo/staff/session/start', {
        method: 'POST',
        token: staff1Login.token,
      });
      assert.equal(dupStart.status, 409);
      assert.equal(dupStart.data.error.code, 'SESSION_ALREADY_ACTIVE');

      // 4. Staff 2 (Joel) starts a walk-in simultaneously -> waitingDurationSeconds MUST be null (never invented!)
      const staff2Start = await apiFetch<DemoStaffPersonalSnapshot>('/api/v1/demo/staff/session/start', {
        method: 'POST',
        token: staff2Login.token,
      });
      assert.equal(staff2Start.status, 200);
      assert.equal(staff2Start.data.staff.activeSession?.arrivalTime, null);

      // 5. Staff 1 completes with Purchased + ₹12,500 + formula-injection remark test
      const completeRes = await apiFetch<{
        snapshot: DemoStaffPersonalSnapshot;
        completedSession: { visitId: string; purchaseAmount: number | null };
      }>('/api/v1/demo/staff/session/complete', {
        method: 'POST',
        token: staff1Login.token,
        body: {
          serviceOutcome: 'Purchased',
          purchaseAmount: 12500,
          remarks: '=HYPERLINK("http://evil.example","Click")',
        },
      });
      assert.equal(completeRes.status, 200);
      assert.equal(completeRes.data.completedSession.purchaseAmount, 12500);

      // Complete Staff 2 session as well
      const complete2 = await apiFetch('/api/v1/demo/staff/session/complete', {
        method: 'POST',
        token: staff2Login.token,
        body: { serviceOutcome: 'Enquiry Only', remarks: 'Walk-in enquiry' },
      });
      assert.equal(complete2.status, 200);

      // 6. Verify dashboard analytics recalculated dynamically (+12,500 revenue)
      const updatedAnalytics = (
        await apiFetch<AnalyticsDashboardResponse>('/api/v1/demo/analytics?datePreset=last_30_days', {
          token: adminLogin.token,
        })
      ).data;
      assert.equal(
        updatedAnalytics.businessAnalytics.totalRecordedSalesRevenue,
        baselineAnalytics.businessAnalytics.totalRecordedSalesRevenue + 12500,
      );

      // 7. Verify Interactions table search & pagination
      const tableRes = await apiFetch<PaginatedInteractionsResponse>(
        `/api/v1/demo/interactions?datePreset=last_30_days&search=${encodeURIComponent(arrivalRes.data.visitId)}&page=1&pageSize=10`,
        { token: managerLogin.token },
      );
      assert.equal(tableRes.status, 200);
      assert.equal(tableRes.data.total, 1);
      assert.equal(tableRes.data.records[0]?.purchaseAmount, 12500);

      // 8. Verify Complete Business Report Excel (.xlsx) workbook structure, totals & formula injection protection
      const excelRes = await fetch(
        `${baseUrl}/api/v1/demo/exports/excel?type=complete&datePreset=last_30_days`,
        { headers: { Authorization: `Bearer ${adminLogin.token}` } },
      );
      assert.equal(excelRes.status, 200);
      assert(
        excelRes.headers
          .get('content-type')
          ?.includes('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
      );
      const excelBuffer = Buffer.from(await excelRes.arrayBuffer());
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(excelBuffer as unknown as ArrayBuffer);

      const sheetNames = wb.worksheets.map((w) => w.name);
      assert.deepEqual(sheetNames, [
        'Executive Summary',
        'Customer Activity',
        'Staff Performance',
        'Daily Report',
        'Hourly Analysis',
        'Sales Report',
        'Lost Opportunities',
        'Follow-up Report',
        'Counter Performance',
        'Staff Activity',
      ]);

      // Verify Customer Activity row count matches dashboard totalMatchingRecords
      const activitySheet = wb.getWorksheet('Customer Activity')!;
      // Rows 1-4 header banner, Row 5 column headers, Rows 6..(5+N) data, Row (6+N) totals
      const expectedTotalRowIdx = 6 + updatedAnalytics.totalMatchingRecords;
      const totalLabel = String(activitySheet.getRow(expectedTotalRowIdx).getCell(1).value);
      assert.equal(totalLabel, `TOTAL (${updatedAnalytics.totalMatchingRecords} records)`);
      const excelRevenueTotal = Number(activitySheet.getRow(expectedTotalRowIdx).getCell(15).value);
      assert.equal(
        excelRevenueTotal,
        updatedAnalytics.businessAnalytics.totalRecordedSalesRevenue,
      );

      // Verify formula injection was neutralized with leading apostrophe
      let foundSanitizedRemark = false;
      activitySheet.eachRow((row, rowNumber) => {
        if (rowNumber >= 6 && rowNumber < expectedTotalRowIdx) {
          const visitCell = String(row.getCell(1).value ?? '');
          if (visitCell === arrivalRes.data.visitId) {
            const remarkVal = String(row.getCell(20).value ?? '');
            assert(
              remarkVal.startsWith("'="),
              `Formula injection not sanitized! Got: ${remarkVal}`,
            );
            foundSanitizedRemark = true;
          }
        }
      });
      assert(foundSanitizedRemark, 'Newly completed interaction not found in exported Excel');

      // 9. Verify Staff personal Excel export only contains Anu's records
      const staffExcelRes = await fetch(
        `${baseUrl}/api/v1/demo/exports/excel?type=staff&datePreset=last_30_days`,
        { headers: { Authorization: `Bearer ${staff1Login.token}` } },
      );
      assert.equal(staffExcelRes.status, 200);
      const staffWb = new ExcelJS.Workbook();
      await staffWb.xlsx.load(Buffer.from(await staffExcelRes.arrayBuffer()) as unknown as ArrayBuffer);
      const staffActSheet = staffWb.getWorksheet('Customer Activity')!;
      staffActSheet.eachRow((row, rowNumber) => {
        if (rowNumber >= 6) {
          const vId = String(row.getCell(1).value ?? '');
          if (vId.startsWith('VIS-')) {
            assert.equal(String(row.getCell(4).value), 'Anu');
          }
        }
      });
    } finally {
      adminSocket.disconnect();
      managerSocket.disconnect();
      for (const login of [adminLogin, managerLogin, staff1Login, staff2Login]) {
        await apiFetch('/api/v1/demo/auth/logout', { method: 'POST', token: login.token });
      }
    }
  });

  it('handles Asia/Kolkata midnight business-day rollover and expired session pruning accurately', async () => {
    let currentClock = new Date('2026-12-12T18:29:30.000Z');
    demoStore.setClockForTesting(() => currentClock);
    assert.equal(getBusinessDateIST(currentClock), '2026-12-12');

    const adminLogin = (
      await apiFetch<DemoLoginResponse>('/api/v1/demo/auth/quick-login', {
        method: 'POST',
        body: { accountId: 'demo-admin' },
      })
    ).data;
    const staff1Login = (
      await apiFetch<DemoLoginResponse>('/api/v1/demo/auth/quick-login', {
        method: 'POST',
        body: { accountId: 'demo-staff-01' },
      })
    ).data;

    await apiFetch('/api/v1/demo/admin/reset', { method: 'POST', token: adminLogin.token });

    const startBeforeMidnight = await apiFetch<DemoStaffPersonalSnapshot>(
      '/api/v1/demo/staff/session/start',
      { method: 'POST', token: staff1Login.token },
    );
    assert.equal(startBeforeMidnight.status, 200);

    // Advance 60 seconds -> 2026-12-13 00:00:30 IST
    currentClock = new Date('2026-12-12T18:30:30.000Z');
    assert.equal(getBusinessDateIST(currentClock), '2026-12-13');

    const afterMidnight = (
      await apiFetch<DemoWorkspaceSnapshot>('/api/v1/demo/workspace', { token: adminLogin.token })
    ).data;

    assert.equal(afterMidnight.summary.customersAttendedToday, 0);
    assert.equal(afterMidnight.counters[0]?.servedToday, 0);
    assert.equal(afterMidnight.summary.activeSessionsCount, 1);
    assert(
      afterMidnight.history.some((entry) => entry.message.includes('Daily rollover (Asia/Kolkata)')),
    );

    // Advance 13 hours -> expired sessions pruned
    currentClock = new Date('2026-12-13T07:30:30.000Z');
    const sysInfo: DemoAdminSystemInfo = demoStore.getAdminSystemInfo(0);
    assert.equal(sysInfo.activeAuthSessions, 0);

    demoStore.setClockForTesting(null);
  });
});
