import React from 'react';
import { LogOut, Monitor } from 'lucide-react';
import { Button, DemoBadge, GlassCard, ThemeToggle } from '@oddform/ui';
import type { DemoUser } from '@oddform/types';

export interface StaffWebNoticeProps {
  user: DemoUser;
  onLogout: () => Promise<void>;
}

export const StaffWebNotice: React.FC<StaffWebNoticeProps> = ({ user, onLogout }) => {
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 md:p-6 bg-[var(--bg-outer)] text-[var(--text-primary)]">
      <div className="glass-surface w-full max-w-lg rounded-[26px] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <DemoBadge label="DEMONSTRATION MODE" />
          <ThemeToggle />
        </div>

        <GlassCard variant="primary" padding="lg">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-full text-white shrink-0"
              style={{ background: 'var(--accent-gradient)' }}
            >
              <Monitor className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h1 className="text-base font-medium text-[var(--text-primary)]">
                {user.name} · {user.assignedCounterLabel ?? 'Assigned Counter'}
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">{user.email}</p>
            </div>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            Open <strong>Oddform Staff Workspace</strong> from the Windows Start menu, then sign in
            there as {user.name} to use your counter.
          </p>
          {import.meta.env.DEV && (
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Running from source? Run <code>npm.cmd run dev:desktop</code> from the project folder.
            </p>
          )}

          <div className="mt-5 flex justify-end">
            <Button
              variant="primary"
              size="md"
              onClick={() => void onLogout()}
              leftIcon={<LogOut className="h-4 w-4" strokeWidth={1.75} />}
            >
              Sign Out & Return to Login
            </Button>
          </div>
        </GlassCard>
      </div>
    </div>
  );
};
