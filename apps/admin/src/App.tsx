import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { ApiRequestError, LoginScreen, StartupLoaderCard, useBackendStartup } from '@oddform/ui';
import type {
  DemoAccountId,
  DemoAuthConfig,
  DemoUser,
  DemoWorkspaceSnapshot,
  RealtimeClientToServerEvents,
  RealtimeServerToClientEvents,
} from '@oddform/types';
import { getStoredToken, setStoredToken, SOCKET_URL, webApi } from './api';
import { AdminWorkspace } from './components/AdminWorkspace';
import { ManagerWorkspace } from './components/ManagerWorkspace';
import { StaffWebNotice } from './components/StaffWebNotice';

type TypedSocket = Socket<RealtimeServerToClientEvents, RealtimeClientToServerEvents>;

function navigateTo(path: string, replace = false): void {
  if (window.location.pathname === path) return;
  if (replace) {
    window.history.replaceState(null, '', path);
  } else {
    window.history.pushState(null, '', path);
  }
}

function getDefaultPathForRole(role: DemoUser['role']): string {
  if (role === 'ADMIN') return '/admin';
  if (role === 'MANAGER') return '/manager';
  return '/staff';
}

export const App: React.FC = () => {
  const startup = useBackendStartup<DemoAuthConfig>(
    (signal) => webApi.getDemoConfig(signal),
  );
  const config = startup.data;

  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<DemoUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() => Boolean(getStoredToken()));

  const [snapshot, setSnapshot] = useState<DemoWorkspaceSnapshot | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [liveSyncNonce, setLiveSyncNonce] = useState(0);

  const socketRef = useRef<TypedSocket | null>(null);

  // Validate stored session token once backend startup connectivity is confirmed
  useEffect(() => {
    let active = true;
    const stored = getStoredToken();
    if (!stored) {
      setAuthChecking(false);
      navigateTo('/login', true);
      return;
    }

    if (startup.isConnecting) {
      return;
    }

    if (startup.status === 'error') {
      setAuthChecking(false);
      navigateTo('/login', true);
      return;
    }

    const restore = async () => {
      try {
        const session = await webApi.getMe(stored);
        if (!active) return;
        setToken(stored);
        setUser(session.user);
        setSessionNotice(null);
        navigateTo(getDefaultPathForRole(session.user.role), true);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
          setStoredToken(null);
          setToken(null);
          setUser(null);
        }
        navigateTo('/login', true);
      } finally {
        if (active) {
          setAuthChecking(false);
        }
      }
    };
    void restore();

    return () => {
      active = false;
    };
  }, [startup.isConnecting, startup.status]);

  // Enforce role-based URL alignment on browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      if (!user) {
        navigateTo('/login', true);
        return;
      }
      const target = getDefaultPathForRole(user.role);
      if (window.location.pathname !== target) {
        navigateTo(target, true);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user]);

  const fetchWorkspaceSnapshot = useCallback(async () => {
    if (!token || !user || (user.role !== 'ADMIN' && user.role !== 'MANAGER')) return;
    const data = await webApi.getWorkspace(token);
    setSnapshot(data);
  }, [token, user]);

  // Connect authenticated Socket.IO client for Admin & Manager live updates
  useEffect(() => {
    if (!token || !user || (user.role !== 'ADMIN' && user.role !== 'MANAGER')) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
      setSnapshot(null);
      return;
    }

    void fetchWorkspaceSnapshot().catch(() => {
      // Socket push will populate once connected
    });

    const socket: TypedSocket = io(SOCKET_URL, {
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
      void fetchWorkspaceSnapshot().catch(() => {});
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('connect_error', (err) => {
      setSocketConnected(false);
      if (err.message === 'SESSION_INVALID' || err.message === 'UNAUTHORIZED') {
        setStoredToken(null);
        setToken(null);
        setUser(null);
        setSnapshot(null);
        setSessionNotice('Your session expired or the server restarted. Please sign in again.');
        navigateTo('/login', true);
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
      setSnapshot(nextSnapshot);
      setLiveSyncNonce((n) => n + 1);
    });

    socket.on('demo:interaction-updated', () => {
      setLiveSyncNonce((n) => n + 1);
    });

    socket.on('demo:session-invalidated', () => {
      setStoredToken(null);
      setToken(null);
      setUser(null);
      setSnapshot(null);
      navigateTo('/login', true);
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [token, user, fetchWorkspaceSnapshot]);

  const completeLogin = (nextToken: string, nextUser: DemoUser) => {
    setSessionNotice(null);
    setStoredToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    navigateTo(getDefaultPathForRole(nextUser.role));
  };

  const handleManualLogin = async (email: string, password: string) => {
    const res = await webApi.login(email, password);
    completeLogin(res.token, res.user);
  };

  const handleQuickLogin = async (accountId: DemoAccountId) => {
    const res = await webApi.quickLogin(accountId);
    completeLogin(res.token, res.user);
  };

  const handleLogout = async () => {
    const currentToken = token;
    socketRef.current?.disconnect();
    socketRef.current = null;
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setSnapshot(null);
    setSocketConnected(false);
    navigateTo('/login');
    if (currentToken) {
      try {
        await webApi.logout(currentToken);
      } catch {
        // Session already cleared locally
      }
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center p-4 bg-[var(--bg-outer)] text-[var(--text-primary)]">
        <div className="glass-surface w-full max-w-md rounded-[24px] p-5">
          <StartupLoaderCard
            extendedWait={startup.isExtendedWait}
            initialSubtitle="Restoring demonstration session..."
          />
        </div>
      </div>
    );
  }

  if (!user || !token) {
    return (
      <LoginScreen
        portalLabel="Web Portal · Admin & Manager"
        demoMode={config?.demoMode ?? false}
        quickAccessAccounts={config?.quickAccessAccounts ?? []}
        configLoading={startup.isConnecting}
        connectionExtendedWait={startup.isExtendedWait}
        connectionError={startup.error}
        sessionNotice={sessionNotice}
        onRetryConnection={() => {
          setSessionNotice(null);
          startup.retry();
        }}
        onManualLogin={handleManualLogin}
        onQuickLogin={handleQuickLogin}
      />
    );
  }

  if (user.role === 'ADMIN') {
    return (
      <AdminWorkspace
        user={user}
        token={token}
        snapshot={snapshot}
        socketConnected={socketConnected}
        liveSyncNonce={liveSyncNonce}
        onRefreshSnapshot={fetchWorkspaceSnapshot}
        onResetComplete={setSnapshot}
        onLogout={handleLogout}
      />
    );
  }

  if (user.role === 'MANAGER') {
    return (
      <ManagerWorkspace
        user={user}
        token={token}
        snapshot={snapshot}
        socketConnected={socketConnected}
        liveSyncNonce={liveSyncNonce}
        onRefreshSnapshot={fetchWorkspaceSnapshot}
        onLogout={handleLogout}
      />
    );
  }

  return <StaffWebNotice user={user} onLogout={handleLogout} />;
};
