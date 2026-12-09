import type {
  DemoActivityItem,
  DemoNotificationItem,
  DemoStaffPreview,
} from '@oddform/types';

/**
 * Phase One demonstration preview data ONLY.
 * Real staff profiles, attendance rules, queue logic, and counters will be
 * wired to the centralized API in subsequent phases.
 */
export const DEMO_STAFF_PROFILE: DemoStaffPreview = {
  isDemoData: true,
  staffName: 'Elena Vance',
  staffCode: 'STF-014',
  counterLabel: 'Counter 03',
  availability: 'serving',
  activeSessionLabel: 'Token #A-108',
  sessionSeconds: 184,
  dailyCount: 24,
  averageDurationLabel: '04:12',
};

export const DEMO_QUEUE_PREVIEW = [
  { id: 'q-1', token: 'A-109', category: 'General Inquiry', waitLabel: '03m' },
  { id: 'q-2', token: 'A-110', category: 'Document Verification', waitLabel: '06m' },
  { id: 'q-3', token: 'A-111', category: 'Account Update', waitLabel: '09m' },
] as const;

export const DEMO_ACTIVITY_PREVIEW: DemoActivityItem[] = [
  {
    id: 'act-1',
    label: 'Token #A-107',
    counter: 'Counter 03',
    duration: '03:48',
    timestamp: '15:42',
    status: 'completed',
  },
  {
    id: 'act-2',
    label: 'Token #A-106',
    counter: 'Counter 03',
    duration: '05:14',
    timestamp: '15:35',
    status: 'completed',
  },
  {
    id: 'act-3',
    label: 'Token #A-105',
    counter: 'Counter 03',
    duration: '02:51',
    timestamp: '15:24',
    status: 'completed',
  },
];

export const DEMO_NOTIFICATIONS_PREVIEW: DemoNotificationItem[] = [
  {
    id: 'n-1',
    title: 'Phase One Preview Mode',
    detail: 'Displaying demonstration staff data until centralized business workflows are added.',
    timestamp: 'Just now',
    unread: true,
  },
  {
    id: 'n-2',
    title: 'Counter 03 Docked',
    detail: 'Compact workspace positioned at the bottom-right display work area.',
    timestamp: '2m ago',
    unread: false,
  },
];
