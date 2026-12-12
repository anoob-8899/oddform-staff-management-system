import React, { useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Mail,
  Monitor,
  Shield,
  UserCheck,
  Users,
} from 'lucide-react';
import type { DemoAccountId, DemoQuickAccessAccount } from '@oddform/types';
import { Button } from './Button';
import { DemoBadge } from './DemoBadge';
import { GlassCard } from './GlassCard';
import { Input } from './Input';
import { StartupLoaderCard } from './StartupLoaderCard';
import { ThemeToggle } from './ThemeToggle';

export interface LoginScreenProps {
  /** Compact layout for the 1/6-screen Electron desktop workspace */
  compact?: boolean;
  /** Subtitle under Oddform branding */
  portalLabel: string;
  /** Whether backend confirmed DEMO_MODE is active in a non-production environment */
  demoMode: boolean;
  /** Quick-access demo accounts provided by the server when DEMO_MODE is active */
  quickAccessAccounts: DemoQuickAccessAccount[];
  /** Optional loading state while fetching initial auth config */
  configLoading?: boolean;
  /** True when initial backend startup has exceeded 15 seconds (e.g. cold start) */
  connectionExtendedWait?: boolean;
  /** Optional backend connectivity error (shown only after startup retries expire) */
  connectionError?: string | null;
  /** Optional non-blocking notice (e.g. session expired — user can immediately sign in again) */
  sessionNotice?: string | null;
  /** Optional retry handler when backend connectivity fails */
  onRetryConnection?: () => void;
  /** Optional extra footer/configuration slot (e.g. mobile server URL settings) */
  footerSlot?: React.ReactNode;
  /** Hide the built-in theme toggle when the parent chrome (e.g. Electron TitleBar) already renders one */
  hideThemeToggle?: boolean;
  /** Manual email + password sign-in handler */
  onManualLogin: (email: string, password: string) => Promise<void>;
  /** Quick-access sign-in handler (uses the same server-side demo authentication pipeline) */
  onQuickLogin: (accountId: DemoAccountId) => Promise<void>;
}

function getRoleIcon(role: DemoQuickAccessAccount['role']): React.ReactNode {
  if (role === 'ADMIN') return <Shield className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />;
  if (role === 'MANAGER') return <Users className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />;
  return <Monitor className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  compact = false,
  portalLabel,
  demoMode,
  quickAccessAccounts,
  configLoading = false,
  connectionExtendedWait = false,
  connectionError = null,
  sessionNotice = null,
  onRetryConnection,
  footerSlot,
  hideThemeToggle = false,
  onManualLogin,
  onQuickLogin,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [quickLoadingId, setQuickLoadingId] = useState<DemoAccountId | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isBusy = submitting || quickLoadingId !== null;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage('Enter both your username or email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await onManualLogin(email.trim(), password);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickClick = async (accountId: DemoAccountId) => {
    setErrorMessage(null);
    setQuickLoadingId(accountId);
    try {
      await onQuickLogin(accountId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setQuickLoadingId(null);
    }
  };

  const formContent = (
    <div className="space-y-4">
      {/* Header / Branding */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-medium text-white shrink-0"
            style={{ background: 'var(--accent-gradient)' }}
            aria-hidden="true"
          >
            OF
          </div>
          <div>
            <div className="text-xs font-medium uppercase tracking-[0.16em] text-[var(--text-primary)]">
              ODDFORM
            </div>
            <div className="text-xs text-[var(--text-secondary)]">{portalLabel}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {demoMode && <DemoBadge label="DEMONSTRATION MODE" />}
          {!hideThemeToggle && <ThemeToggle />}
        </div>
      </div>

      {configLoading ? (
        <StartupLoaderCard compact={compact} extendedWait={connectionExtendedWait} />
      ) : (
        connectionError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 rounded-[14px] border border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-3 py-2.5 text-xs text-[var(--status-danger)]"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>{connectionError}</span>
            </div>
            {onRetryConnection && (
              <button
                type="button"
                onClick={onRetryConnection}
                disabled={configLoading}
                className="shrink-0 rounded-full border border-[var(--status-danger)] px-2.5 py-0.5 text-[11px] font-medium hover:opacity-80 cursor-pointer disabled:opacity-50"
              >
                Retry
              </button>
            )}
          </div>
        )
      )}

      {!configLoading && !connectionError && sessionNotice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-[14px] border border-[var(--status-warning)] bg-[var(--status-warning-bg)] px-3 py-2.5 text-xs text-[var(--status-warning)]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          <span>{sessionNotice}</span>
        </div>
      )}

      {/* Sign-in Card */}
      <GlassCard variant="primary" padding={compact ? 'md' : 'lg'}>
        <div className="mb-3.5">
          <h1
            className={`${compact ? 'text-base' : 'text-lg'} font-light tracking-[0.02em] text-[var(--text-primary)]`}
          >
            Sign in to your workspace
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {demoMode
              ? 'Authenticate with a demonstration account to open your role-based workspace.'
              : 'Enter your assigned Oddform credentials.'}
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
          <Input
            label="Username or Email"
            type="text"
            autoComplete="username"
            placeholder="admin, manager, staff1, staff2"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isBusy}
            leftIcon={<Mail className="h-3.5 w-3.5" strokeWidth={1.75} />}
          />

          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isBusy}
            leftIcon={<KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />}
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                ) : (
                  <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
              </button>
            }
          />

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[12px] border border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>{errorMessage}</span>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size={compact ? 'md' : 'lg'}
            className="w-full"
            loading={submitting}
            disabled={isBusy || configLoading || Boolean(connectionError)}
            leftIcon={<LogIn className="h-4 w-4" strokeWidth={1.75} />}
          >
            {submitting ? 'Signing in...' : configLoading ? 'Connecting...' : 'Sign In'}
          </Button>
        </form>
      </GlassCard>

      {/* Quick-Access Demonstration Account Panel — strictly rendered only when DEMO_MODE is active */}
      {!configLoading && demoMode && quickAccessAccounts.length > 0 && (
        <GlassCard variant="secondary" padding={compact ? 'sm' : 'md'}>
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-secondary)]">
              <UserCheck className="h-3.5 w-3.5 text-[var(--accent-start)]" strokeWidth={1.75} />
              <span>Demo Quick-Access Accounts</span>
            </div>
            <span className="text-[10px] text-[var(--text-muted)]">Demo Mode Only</span>
          </div>

          <div className={`grid ${compact ? 'grid-cols-1 gap-1.5' : 'grid-cols-1 sm:grid-cols-2 gap-2'}`}>
            {quickAccessAccounts.map((account) => {
              const loadingThis = quickLoadingId === account.id;
              return (
                <button
                  key={account.id}
                  type="button"
                  disabled={isBusy || Boolean(connectionError)}
                  onClick={() => void handleQuickClick(account.id)}
                  className="glass-card-primary glass-card-interactive flex items-center justify-between gap-2 rounded-[14px] px-3 py-2 text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[var(--accent-start)]">{getRoleIcon(account.role)}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {loadingThis ? 'Signing in...' : account.label}
                      </div>
                      <div className="text-[10px] text-[var(--text-secondary)] truncate">
                        {account.username} · {account.name}
                        {account.counterLabel ? ` · ${account.counterLabel}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full border border-[var(--border-glass-subtle)] bg-[var(--bg-card-secondary-glass)] px-2 py-0.5 text-[9px] font-medium uppercase tracking-[0.08em] text-[var(--text-secondary)] shrink-0">
                    {account.role}
                  </span>
                </button>
              );
            })}
          </div>
        </GlassCard>
      )}

      {footerSlot}
    </div>
  );

  if (compact) {
    return <div className="px-4 py-3">{formContent}</div>;
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 md:p-6 bg-[var(--bg-outer)] text-[var(--text-primary)]">
      <div className="glass-surface w-full max-w-xl rounded-[26px] p-6 md:p-7">
        {formContent}
      </div>
    </div>
  );
};
