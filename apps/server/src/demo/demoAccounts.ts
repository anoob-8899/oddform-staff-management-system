import crypto from 'node:crypto';
import type { DemoAccountId, DemoQuickAccessAccount, DemoUser } from '@oddform/types';
import { env } from '../config/env.js';

export interface DemoAccountRecord {
  user: DemoUser;
  quickAccessLabel: string;
  passwordSalt: string;
  passwordHash: string;
}

/**
 * Explicit DEMO_MODE gate.
 * In production, demonstration accounts remain strictly disabled even if DEMO_MODE=true,
 * unless DEMO_HOSTED_ENABLED=true is also explicitly set for a dedicated hosted client demo.
 */
export function isDemoModeEnabled(): boolean {
  if (!env.DEMO_MODE) {
    return false;
  }
  if (env.NODE_ENV === 'production') {
    return env.DEMO_HOSTED_ENABLED === true;
  }
  return true;
}

/**
 * Quick one-click demo login buttons are enabled by default in local non-production dev,
 * and disabled by default in hosted production demos unless DEMO_QUICK_LOGIN_ENABLED=true.
 */
export function isQuickLoginEnabled(): boolean {
  if (!isDemoModeEnabled()) {
    return false;
  }
  if (env.DEMO_QUICK_LOGIN_ENABLED !== undefined) {
    return env.DEMO_QUICK_LOGIN_ENABLED;
  }
  return env.NODE_ENV !== 'production';
}

/**
 * Isolated demonstration accounts for client presentations.
 * Passwords are stored exclusively as salted scrypt hashes — never plaintext.
 */
const DEMO_ACCOUNTS: readonly DemoAccountRecord[] = [
  {
    user: {
      id: 'demo-admin',
      username: 'admin',
      name: 'Demo Admin',
      email: 'admin@oddform.demo',
      role: 'ADMIN',
    },
    quickAccessLabel: 'Login as Administrator',
    passwordSalt: '89ad36d427105f89d2ab14014ba9a947',
    passwordHash:
      'aeba121331fdb48fde2069de25cd2c1605238b57e5900ef41d6cbd5e8d8adfb078691bcabf40917382772fd22fea319f4c329409221073ba0fa94e1d62156be3',
  },
  {
    user: {
      id: 'demo-manager',
      username: 'manager',
      name: 'Demo Manager',
      email: 'manager@oddform.demo',
      role: 'MANAGER',
    },
    quickAccessLabel: 'Login as Manager',
    passwordSalt: 'ba062c93e0e5de10e70274ff4137463c',
    passwordHash:
      'ee4451104f4d5e70504b3759c2be1e3533c30180acd80ab0e923f54fddfe728189df4e1d6de916374e6a9d66d53aa016a2cc8f068b88bbfd67256ef38743388a',
  },
  {
    user: {
      id: 'demo-staff-01',
      username: 'staff1',
      name: 'Anu',
      email: 'staff01@oddform.demo',
      role: 'STAFF',
      staffCode: 'STF-01',
      assignedCounterId: 'counter-01',
      assignedCounterLabel: 'Counter 01',
    },
    quickAccessLabel: 'Login as Anu (Counter 01)',
    passwordSalt: '47c5f159e6e42a0eb854a32951f38f5f',
    passwordHash:
      'd5b3effabe344424248eddcdb1926604e56d14d41b2629f651ab960fc48f7ad01c22309a924a83ceeefae4f3570878b748812bdc05b5177df22e551ce68708af',
  },
  {
    user: {
      id: 'demo-staff-02',
      username: 'staff2',
      name: 'Joel',
      email: 'staff02@oddform.demo',
      role: 'STAFF',
      staffCode: 'STF-02',
      assignedCounterId: 'counter-02',
      assignedCounterLabel: 'Counter 02',
    },
    quickAccessLabel: 'Login as Joel (Counter 02)',
    passwordSalt: 'fd31768fa01f09b63d6054b734673659',
    passwordHash:
      'a733dec5a08d9378655fab4998ee441cf69d4f32c73d8a66f735e4fb9a1ed6591f485130f3baf4e03009dfeee8ee115e1268bc65c960c350ad8391e07854486d',
  },
] as const;

export function findDemoAccountByEmail(identifier: string): DemoAccountRecord | undefined {
  const normalized = identifier.trim().toLowerCase();
  return DEMO_ACCOUNTS.find(
    (record) =>
      record.user.email.toLowerCase() === normalized ||
      record.user.username.toLowerCase() === normalized,
  );
}

export function findDemoAccountById(id: DemoAccountId): DemoAccountRecord | undefined {
  return DEMO_ACCOUNTS.find((record) => record.user.id === id);
}

export function verifyDemoPassword(record: DemoAccountRecord, candidatePassword: string): boolean {
  const derived = crypto.scryptSync(candidatePassword, record.passwordSalt, 64);
  const stored = Buffer.from(record.passwordHash, 'hex');
  if (derived.length !== stored.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, stored);
}

export function getQuickAccessAccounts(): DemoQuickAccessAccount[] {
  if (!isQuickLoginEnabled()) {
    return [];
  }
  return DEMO_ACCOUNTS.map((record) => ({
    id: record.user.id,
    username: record.user.username,
    label: record.quickAccessLabel,
    name: record.user.name,
    email: record.user.email,
    role: record.user.role,
    counterLabel: record.user.assignedCounterLabel,
  }));
}

export function listDemoAccountsForAdmin(): Array<{
  id: DemoAccountId;
  username: string;
  name: string;
  email: string;
  role: DemoUser['role'];
  assignedCounterLabel: string | null;
}> {
  return DEMO_ACCOUNTS.map((record) => ({
    id: record.user.id,
    username: record.user.username,
    name: record.user.name,
    email: record.user.email,
    role: record.user.role,
    assignedCounterLabel: record.user.assignedCounterLabel ?? null,
  }));
}
