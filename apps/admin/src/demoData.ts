/**
 * Phase One demonstration preview data ONLY for the Administrator Portal.
 * Not production records; database schemas will be defined in later phases.
 */
export const DEMO_ADMIN_METRICS = [
  { label: 'Connected Staff', value: '06', detail: 'Active workstations (demo)' },
  { label: 'Active Counters', value: '04', detail: 'Of 06 configured (demo)' },
  { label: 'Sessions Today', value: '142', detail: 'Across all counters (demo)' },
  { label: 'Avg Wait Time', value: '04:18', detail: 'Minutes : Seconds (demo)' },
] as const;

export const DEMO_STAFF_ROSTER = [
  {
    id: 'stf-01',
    code: 'STF-014',
    name: 'Elena Vance',
    counter: 'Counter 03',
    status: 'Serving' as const,
    servedToday: 24,
    avgTime: '04:12',
  },
  {
    id: 'stf-02',
    code: 'STF-019',
    name: 'Marcus Sterling',
    counter: 'Counter 01',
    status: 'Available' as const,
    servedToday: 31,
    avgTime: '03:54',
  },
  {
    id: 'stf-03',
    code: 'STF-022',
    name: 'Nadia Chen',
    counter: 'Counter 02',
    status: 'Serving' as const,
    servedToday: 28,
    avgTime: '04:31',
  },
  {
    id: 'stf-04',
    code: 'STF-027',
    name: 'Liam O’Connor',
    counter: 'Counter 04',
    status: 'Away' as const,
    servedToday: 19,
    avgTime: '04:45',
  },
];

export const DEMO_COUNTERS = [
  { id: 'cnt-1', label: 'Counter 01', staff: 'Marcus Sterling', state: 'Open' as const },
  { id: 'cnt-2', label: 'Counter 02', staff: 'Nadia Chen', state: 'Busy' as const },
  { id: 'cnt-3', label: 'Counter 03', staff: 'Elena Vance', state: 'Busy' as const },
  { id: 'cnt-4', label: 'Counter 04', staff: 'Liam O’Connor', state: 'Paused' as const },
];
