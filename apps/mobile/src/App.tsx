import React, { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Server } from 'lucide-react';
import { io, type Socket } from 'socket.io-client';
import {
  ApiRequestError,
  Button,
  GlassCard,
  Input,
  LoginScreen,
  StartupLoaderCard,
  useBackendStartup,
} from '@oddform/ui';
import type {
  DemoAccountId,
  DemoAuthConfig,
  DemoStaffPersonalSnapshot,
  DemoUser,
  DemoWorkspaceSnapshot,
  RealtimeClientToServerEvents,
  RealtimeServerToClientEvents,
} from '@oddform/types';
import {
  getConfiguredServerUrl,
  getStoredMobileToken,
  mobileApi,
  setConfiguredServerUrl,
  setStoredMobileToken,
  type MobileCompletePayload,
} from './api';
import { MobileOpsWorkspace, type OpsMobileTab } from './components/MobileOpsWorkspace';
import { MobileStaffWorkspace, type StaffMobileTab } from './components/MobileStaffWorkspace';
import { formatDuration } from './utils/format';

type TypedSocket = Socket<RealtimeServerToClientEvents, RealtimeClientToServerEvents>;

export const App: React.FC = () => {
  const [serverUrl, setServerUrl] = useState<string>(() => getConfiguredServerUrl());
  const [serverInput, setServerInput] = useState<string>(() => getConfiguredServerUrl());
  const [serverEditorOpen, setServerEditorOpen] = useState(false);
  const [serverSaveError, setServerSaveError] = useState<string | null>(null);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const startup = useBackendStartup<DemoAuthConfig>(
    (signal) => mobileApi.getDemoConfig(serverUrl, signal),
    { resetKey: serverUrl },
  );
  const config = startup.data;
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const [token, setToken] = useState<string | null>(() => getStoredMobileToken());
  const [user, setUser] = useState<DemoUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() => Boolean(getStoredMobileToken()));

  const [opsSnapshot, setOpsSnapshot] = useState<DemoWorkspaceSnapshot | null>(null);
  const [staffSnapshot, setStaffSnapshot] = useState<DemoStaffPersonalSnapshot | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);

  const [staffTab, setStaffTab] = useState<StaffMobileTab>('home');
  const [opsTab, setOpsTab] = useState<OpsMobileTab>('overview');
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastCompletedNote, setLastCompletedNote] = useState<string | null>(null);

  const socketRef = useRef<TypedSocket | null>(null);

  // Track device network connectivity
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Restore persisted mobile session across app restarts once startup connectivity is confirmed
  useEffect(() => {
    let active = true;
    const stored = getStoredMobileToken();
    if (!stored) {
      setAuthChecking(false);
      return;
    }

    if (startup.isConnecting) {
      return;
    }

    if (startup.status === 'error') {
      setAuthChecking(false);
      return;
    }

    const restore = async () => {
      try {
        const session = await mobileApi.getMe(stored);
        if (!active) return;
        setToken(stored);
        setUser(session.user);
        setSessionNotice(null);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
          setStoredMobileToken(null);
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    };
    void restore();

    return () => {
      active = false;
    };
  }, [serverUrl, startup.isConnecting, startup.status]);

  // Android hardware back-button handling
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const listenerPromise = CapacitorApp.addListener('backButton', () => {
      if (logoutConfirmOpen) {
        setLogoutConfirmOpen(false);
        return;
      }
      if (resetModalOpen) {
        setResetModalOpen(false);
        return;
      }
      if (user?.role === 'STAFF' && staffTab !== 'home') {
        setStaffTab('home');
        return;
      }
      if ((user?.role === 'ADMIN' || user?.role === 'MANAGER') && opsTab !== 'overview') {
        setOpsTab('overview');
        return;
      }
      void CapacitorApp.minimizeApp();
    });

    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [logoutConfirmOpen, resetModalOpen, user, staffTab, opsTab]);

  const refreshOpsSnapshot = useCallback(async () => {
    if (!token || !user || (user.role !== 'ADMIN' && user.role !== 'MANAGER')) return;
    const data = await mobileApi.getWorkspace(token);
    setOpsSnapshot(data);
  }, [token, user]);

  const refreshStaffSnapshot = useCallback(async () => {
    if (!token || !user || user.role !== 'STAFF') return;
    const data = await mobileApi.getStaffSnapshot(token);
    setStaffSnapshot(data);
  }, [token, user]);

  // Connect authenticated Socket.IO client
  useEffect(() => {
    if (!token || !user) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
      setOpsSnapshot(null);
      setStaffSnapshot(null);
      return;
    }

    if (user.role === 'STAFF') {
      void refreshStaffSnapshot().catch(() => {});
    } else {
      void refreshOpsSnapshot().catch(() => {});
    }

    const socket: TypedSocket = io(serverUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1_500,
      reconnectionDelayMax: 10_000,
      randomizationFactor: 0.3,
      timeout: 20_000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      if (user.role === 'STAFF') {
        void refreshStaffSnapshot().catch(() => {});
      } else {
        void refreshOpsSnapshot().catch(() => {});
      }
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('connect_error', (err) => {
      setSocketConnected(false);
      if (err.message === 'SESSION_INVALID' || err.message === 'UNAUTHORIZED') {
        setStoredMobileToken(null);
        setToken(null);
        setUser(null);
        setOpsSnapshot(null);
        setStaffSnapshot(null);
        setSessionNotice('Your session expired or the server restarted. Please sign in again.');
      }
    });

    const handleOnline = () => {
      if (socket.disconnected) {
        socket.connect();
      }
    };
    const handleOffline = () => {
      setSocketConnected(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    socket.on('demo:state-updated', (nextSnapshot) => {
      setOpsSnapshot(nextSnapshot);
    });

    socket.on('demo:staff-updated', (nextSnapshot) => {
      setStaffSnapshot(nextSnapshot);
      const latestEvent = nextSnapshot.history[0];
      if (latestEvent?.type === 'SYSTEM_RESET' || nextSnapshot.staff.activeSession) {
        setLastCompletedNote(null);
        setActionError(null);
      }
    });

    socket.on('demo:session-invalidated', () => {
      setStoredMobileToken(null);
      setToken(null);
      setUser(null);
      setOpsSnapshot(null);
      setStaffSnapshot(null);
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [token, user, serverUrl, refreshOpsSnapshot, refreshStaffSnapshot]);

  const handleUpdateServerUrl = async (nextUrl: string) => {
    const normalized = setConfiguredServerUrl(nextUrl);
    await mobileApi.getHealth(normalized);
    setServerUrl(normalized);
    setServerInput(normalized);
    setServerSaveError(null);
    setServerEditorOpen(false);
    if (normalized === serverUrl) {
      startup.retry();
    }
  };

  const handleManualLogin = async (email: string, password: string) => {
    const res = await mobileApi.login(email, password);
    setSessionNotice(null);
    setStoredMobileToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setStaffTab('home');
    setOpsTab('overview');
    setActionError(null);
    setLastCompletedNote(null);
  };

  const handleQuickLogin = async (accountId: DemoAccountId) => {
    const res = await mobileApi.quickLogin(accountId);
    setSessionNotice(null);
    setStoredMobileToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setStaffTab('home');
    setOpsTab('overview');
    setActionError(null);
    setLastCompletedNote(null);
  };

  const executeLogout = async () => {
    setLogoutConfirmOpen(false);
    const currentToken = token;
    socketRef.current?.disconnect();
    socketRef.current = null;
    setStoredMobileToken(null);
    setToken(null);
    setUser(null);
    setOpsSnapshot(null);
    setStaffSnapshot(null);
    setSocketConnected(false);
    setActionError(null);
    setLastCompletedNote(null);
    if (currentToken) {
      try {
        await mobileApi.logout(currentToken);
      } catch {
        // Already cleared locally
      }
    }
  };

  const handleLogout = async () => {
    if (user?.role === 'STAFF' && staffSnapshot?.staff.activeSession) {
      setLogoutConfirmOpen(true);
      return;
    }
    await executeLogout();
  };

  const handleRegisterArrival = async () => {
    if (!token || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    try {
      await mobileApi.registerArrival(token, 'Product Enquiry');
      await refreshStaffSnapshot();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to register customer arrival.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAttendCustomer = async (visitId?: string) => {
    if (!token || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    setLastCompletedNote(null);
    try {
      const updated = await mobileApi.startCustomerSession(
        token,
        visitId ? { visitId } : undefined,
      );
      setStaffSnapshot(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to start customer session.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdatePurpose = async (visitPurpose: string) => {
    if (!token) return;
    try {
      const updated = await mobileApi.updateSessionPurpose(token, visitPurpose);
      setStaffSnapshot(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update visit purpose.');
    }
  };

  const handleCompleteSession = async (payload?: MobileCompletePayload) => {
    if (!token || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await mobileApi.completeCustomerSession(token, payload);
      setStaffSnapshot(res.snapshot);
      setLastCompletedNote(
        `Completed Token #${res.completedSession.tokenNumber} in ${formatDuration(
          res.completedSession.durationSeconds,
        )} · ${res.completedSession.outcome ?? 'Completed'}`,
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to complete customer session.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStatusChange = async (nextStatus: 'AVAILABLE' | 'AWAY') => {
    if (!token || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const updated = await mobileApi.updateAvailability(token, nextStatus);
      setStaffSnapshot(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setActionLoading(false);
    }
  };

  if (authChecking) {
    return (
      <div className="safe-top safe-bottom min-h-screen w-full flex items-center justify-center p-4 bg-[var(--bg-outer)] text-[var(--text-primary)]">
        <div className="glass-surface w-full max-w-md rounded-[24px] p-5">
          <StartupLoaderCard
            extendedWait={startup.isExtendedWait}
            initialSubtitle="Restoring session..."
          />
        </div>
      </div>
    );
  }

  if (!user || !token) {
    return (
      <div className="safe-top safe-bottom min-h-screen bg-[var(--bg-outer)]">
        <LoginScreen
          portalLabel="Mobile Workspace · Android"
          demoMode={config?.demoMode ?? false}
          quickAccessAccounts={config?.quickAccessAccounts ?? []}
          configLoading={startup.isConnecting}
          connectionExtendedWait={startup.isExtendedWait}
          connectionError={
            !startup.isConnecting
              ? !isOnline
                ? 'Device is offline. Connect to Wi-Fi or mobile data.'
                : startup.error
              : null
          }
          sessionNotice={sessionNotice}
          onRetryConnection={() => {
            setSessionNotice(null);
            startup.retry();
          }}
          onManualLogin={handleManualLogin}
          onQuickLogin={handleQuickLogin}
          footerSlot={
            <GlassCard variant="secondary" padding="sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] min-w-0">
                  <Server className="h-3.5 w-3.5 text-[var(--accent-start)] shrink-0" />
                  <span className="truncate">{serverUrl}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setServerEditorOpen((prev) => !prev);
                    setServerSaveError(null);
                  }}
                  className="text-[11px] font-medium text-[var(--accent-start)] shrink-0 cursor-pointer"
                >
                  {serverEditorOpen ? 'Close' : 'Configure'}
                </button>
              </div>
              {serverEditorOpen && (
                <div className="mt-2.5 space-y-2 border-t border-[var(--border-divider)] pt-2.5">
                  <Input
                    label="Centralized Backend URL"
                    value={serverInput}
                    onChange={(e) => setServerInput(e.target.value)}
                    placeholder="https://oddform-staff-server.onrender.com"
                  />
                  {serverSaveError && (
                    <p className="text-xs text-[var(--status-danger)]">{serverSaveError}</p>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      void handleUpdateServerUrl(serverInput).catch((err) => {
                        setServerSaveError(
                          err instanceof Error ? err.message : 'Unable to connect to server.',
                        );
                      });
                    }}
                  >
                    Test & Save Server
                  </Button>
                </div>
              )}
            </GlassCard>
          }
        />
      </div>
    );
  }

  if (user.role === 'STAFF') {
    return (
      <MobileStaffWorkspace
        user={user}
        token={token}
        snapshot={staffSnapshot}
        socketConnected={socketConnected}
        isOnline={isOnline}
        serverUrl={serverUrl}
        activeTab={staffTab}
        onTabChange={setStaffTab}
        actionLoading={actionLoading}
        actionError={actionError}
        lastCompletedNote={lastCompletedNote}
        logoutConfirmOpen={logoutConfirmOpen}
        onSetLogoutConfirmOpen={setLogoutConfirmOpen}
        onRegisterArrival={handleRegisterArrival}
        onAttendCustomer={handleAttendCustomer}
        onUpdatePurpose={handleUpdatePurpose}
        onCompleteSession={handleCompleteSession}
        onStatusChange={handleStatusChange}
        onRefresh={refreshStaffSnapshot}
        onUpdateServerUrl={handleUpdateServerUrl}
        onLogout={handleLogout}
        onConfirmLogout={executeLogout}
      />
    );
  }

  return (
    <MobileOpsWorkspace
      user={user}
      token={token}
      snapshot={opsSnapshot}
      socketConnected={socketConnected}
      isOnline={isOnline}
      serverUrl={serverUrl}
      activeTab={opsTab}
      onTabChange={setOpsTab}
      resetModalOpen={resetModalOpen}
      onSetResetModalOpen={setResetModalOpen}
      onRefresh={refreshOpsSnapshot}
      onResetComplete={setOpsSnapshot}
      onUpdateServerUrl={handleUpdateServerUrl}
      onLogout={handleLogout}
    />
  );
};
