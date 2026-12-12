import type {
  CustomerInteractionRecord,
  DemoAccountId,
  DemoCategoryConfig,
  InteractionSessionStatus,
  PurchaseStatus,
  StaffDailyActivityRecord,
} from '@oddform/types';

export const DEFAULT_CATEGORY_CONFIG: DemoCategoryConfig = {
  visitPurposes: [
    'General Enquiry',
    'Product Enquiry',
    'Product Purchase',
    'Product Demonstration',
    'Price Enquiry',
    'Product Collection',
    'Exchange',
    'Return',
    'Complaint',
    'After-Sales Service',
    'Follow-up Visit',
    'Other',
  ],
  serviceOutcomes: [
    'Purchased',
    'Enquiry Only',
    'Follow-up Required',
    'Product Unavailable',
    'Price Concern',
    'Customer Not Interested',
    'Service Completed',
    'Complaint Resolved',
    'Customer Left',
    'Other',
  ],
  unsuccessfulSaleReasons: [
    'Product Unavailable',
    'Price Concern',
    'Customer Not Interested',
    'Comparing Competitors',
    'Preferred Variant Out of Stock',
    'Budget Constraint',
    'Needs Family Approval',
  ],
};

export const NON_SALES_PURPOSES = new Set([
  'Complaint',
  'Return',
  'Exchange',
  'After-Sales Service',
  'Product Collection',
]);

export const SALES_ELIGIBLE_PURPOSES = new Set([
  'Product Purchase',
  'Product Enquiry',
  'Product Demonstration',
  'Price Enquiry',
  'Follow-up Visit',
  'General Enquiry',
  'Other',
]);

/** Deterministic Mulberry32 PRNG */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Returns YYYY-MM-DD in Asia/Kolkata for a given UTC Date */
export function formatISTDate(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Creates a UTC Date from YYYY-MM-DD and minutes-since-midnight in IST */
export function istDateMinutesToUtc(dateStr: string, minutesFromMidnight: number): Date {
  const parts = dateStr.split('-').map(Number);
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  const utcMidnightMs = Date.UTC(y, m - 1, d, 0, 0, 0) - IST_OFFSET_MS;
  return new Date(utcMidnightMs + Math.round(minutesFromMidnight * 60_000));
}

/** Shifts a YYYY-MM-DD date string by deltaDays */
export function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  const parts = dateStr.split('-').map(Number);
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/** Returns 0 (Sun) .. 6 (Sat) for a YYYY-MM-DD date string */
export function getDayOfWeek(dateStr: string): number {
  const parts = dateStr.split('-').map(Number);
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Returns minutes since IST midnight for a UTC Date */
export function getISTMinutesFromMidnight(date: Date): number {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes() + ist.getUTCSeconds() / 60;
}

interface StaffProfile {
  id: DemoAccountId;
  name: string;
  counterId: string;
  counterLabel: string;
  breaks: Array<{ startMin: number; endMin: number }>;
  avgServiceMin: number;
  serviceSpreadMin: number;
  purchaseConversionBias: number;
  avgTicketMin: number;
  avgTicketMax: number;
  trafficShare: number;
}

const STAFF_PROFILES: readonly [StaffProfile, StaffProfile] = [
  {
    id: 'demo-staff-01',
    name: 'Anu',
    counterId: 'counter-01',
    counterLabel: 'Counter 01',
    breaks: [
      { startMin: 13 * 60, endMin: 13 * 60 + 45 }, // 13:00 - 13:45 lunch
      { startMin: 16 * 60 + 15, endMin: 16 * 60 + 30 }, // 16:15 - 16:30 tea
    ],
    avgServiceMin: 7.8,
    serviceSpreadMin: 3.4,
    purchaseConversionBias: 0.63,
    avgTicketMin: 3500,
    avgTicketMax: 15500,
    trafficShare: 0.54,
  },
  {
    id: 'demo-staff-02',
    name: 'Joel',
    counterId: 'counter-02',
    counterLabel: 'Counter 02',
    breaks: [
      { startMin: 13 * 60 + 45, endMin: 14 * 60 + 30 }, // 13:45 - 14:30 lunch
      { startMin: 16 * 60 + 30, endMin: 16 * 60 + 45 }, // 16:30 - 16:45 tea
    ],
    avgServiceMin: 9.8,
    serviceSpreadMin: 4.2,
    purchaseConversionBias: 0.57,
    avgTicketMin: 5800,
    avgTicketMax: 24500,
    trafficShare: 0.46,
  },
];

function weightedPick<T>(rng: () => number, items: Array<{ item: T; weight: number }>): T {
  const total = items.reduce((sum, entry) => sum + entry.weight, 0);
  let target = rng() * total;
  for (const entry of items) {
    target -= entry.weight;
    if (target <= 0) return entry.item;
  }
  return items[items.length - 1]!.item;
}

const PURPOSE_WEIGHTS: Array<{ item: string; weight: number }> = [
  { item: 'Product Purchase', weight: 28 },
  { item: 'Product Enquiry', weight: 18 },
  { item: 'Product Demonstration', weight: 12 },
  { item: 'Price Enquiry', weight: 11 },
  { item: 'General Enquiry', weight: 7 },
  { item: 'Follow-up Visit', weight: 6 },
  { item: 'Product Collection', weight: 5 },
  { item: 'After-Sales Service', weight: 4 },
  { item: 'Exchange', weight: 3 },
  { item: 'Complaint', weight: 3 },
  { item: 'Return', weight: 2 },
  { item: 'Other', weight: 1 },
];

const LOST_REASON_WEIGHTS: Array<{ item: string; weight: number }> = [
  { item: 'Product Unavailable', weight: 32 },
  { item: 'Price Concern', weight: 28 },
  { item: 'Customer Not Interested', weight: 15 },
  { item: 'Preferred Variant Out of Stock', weight: 10 },
  { item: 'Comparing Competitors', weight: 8 },
  { item: 'Needs Family Approval', weight: 7 },
];

const REMARKS_BY_OUTCOME: Record<string, string[]> = {
  Purchased: [
    'Completed purchase with standard warranty registration.',
    'Customer selected premium finish and paid via UPI.',
    'Quick decision after live counter demonstration.',
    'Bundle accessory added during checkout.',
    'Repeat customer; smooth billing and handover.',
  ],
  'Enquiry Only': [
    'Shared product brochure and specification sheet.',
    'Customer reviewing dimensions before finalizing.',
    'Explained warranty and EMI options.',
  ],
  'Follow-up Required': [
    'Requested callback once new shipment arrives.',
    'Will confirm colour preference after checking at home.',
    'Needs formal quotation for bulk order.',
    'Follow up regarding seasonal discount eligibility.',
  ],
  'Product Unavailable': [
    'Requested model currently out of stock at showroom.',
    'Preferred size/variant unavailable; noted restock interest.',
    'Item on backorder from central warehouse.',
  ],
  'Price Concern': [
    'Customer found pricing higher than expected budget.',
    'Asked for additional festive discount beyond limit.',
    'Comparing against online marketplace pricing.',
  ],
  'Customer Not Interested': [
    'Feature set did not match customer requirement.',
    'Decided to postpone purchase.',
  ],
  'Service Completed': [
    'Routine service check and handover completed.',
    'Product collected and verified by customer.',
    'Exchange processed cleanly with receipt.',
  ],
  'Complaint Resolved': [
    'Issue inspected and resolved at counter.',
    'Replacement part issued under warranty.',
  ],
  'Customer Left': [
    'Left waiting area during peak rush before token was called.',
    'Unable to wait due to personal schedule.',
  ],
  Other: ['General counter assistance provided.'],
};

function pickArrivalMinutes(rng: () => number): number {
  // Business hours: 09:30 (570) to 20:15 (1215)
  // Morning rush: 10:30-12:30 (630-750), Evening rush: 17:00-19:30 (1020-1170)
  const band = weightedPick(rng, [
    { item: 'early', weight: 10 }, // 09:30 - 10:30
    { item: 'morning_rush', weight: 24 }, // 10:30 - 12:30
    { item: 'midday', weight: 16 }, // 12:30 - 15:00
    { item: 'afternoon', weight: 14 }, // 15:00 - 17:00
    { item: 'evening_rush', weight: 28 }, // 17:00 - 19:30
    { item: 'late', weight: 8 }, // 19:30 - 20:15
  ]);

  switch (band) {
    case 'early':
      return 570 + rng() * 60;
    case 'morning_rush':
      return 630 + rng() * 120;
    case 'midday':
      return 750 + rng() * 150;
    case 'afternoon':
      return 900 + rng() * 120;
    case 'evening_rush':
      return 1020 + rng() * 150;
    default:
      return 1170 + rng() * 45;
  }
}

function isPeakHourMinute(minute: number): boolean {
  return (minute >= 630 && minute <= 750) || (minute >= 1020 && minute <= 1170);
}

function advancePastBreaks(
  startMin: number,
  durationMin: number,
  breaks: Array<{ startMin: number; endMin: number }>,
): number {
  let candidate = startMin;
  for (const brk of breaks) {
    // If session starts inside break or overlaps break, push past break end
    if (candidate < brk.endMin && candidate + durationMin > brk.startMin) {
      candidate = brk.endMin + 1;
    }
  }
  return candidate;
}

export interface GeneratedDemoDataset {
  interactions: CustomerInteractionRecord[];
  staffActivities: StaffDailyActivityRecord[];
  nextTokenSequence: number;
  todayVisitCounter: number;
}

export function generateDeterministicDemoDataset(nowDate: Date): GeneratedDemoDataset {
  const rng = createSeededRng(0x0ddf0711);
  const todayStr = formatISTDate(nowDate);
  const nowMinutesIST = getISTMinutesFromMidnight(nowDate);

  const interactions: CustomerInteractionRecord[] = [];
  const staffActivities: StaffDailyActivityRecord[] = [];

  let globalTokenSeq = 100;
  let todayVisitCounter = 0;

  // Generate 30 days: from 29 days ago up to today (inclusive)
  for (let dayOffset = -29; dayOffset <= 0; dayOffset += 1) {
    const dateStr = addDaysToDateStr(todayStr, dayOffset);
    const isToday = dayOffset === 0;
    const dow = getDayOfWeek(dateStr); // 0=Sun, 6=Sat
    const isWeekend = dow === 0 || dow === 6;

    // Target daily customer volume: weekdays 21–27, weekends 31–38 (totals ~720–780 over 30 days)
    const baseVolume = isWeekend
      ? 31 + Math.floor(rng() * 8)
      : 21 + Math.floor(rng() * 7);

    // Slight growth trend in recent 10 days for realistic business insights
    const trendBoost = dayOffset >= -10 ? Math.floor(rng() * 3) : 0;
    const targetDayCount = baseVolume + trendBoost;

    // Generate raw arrival minutes sorted chronologically
    const arrivalMins: number[] = [];
    for (let i = 0; i < targetDayCount; i += 1) {
      arrivalMins.push(pickArrivalMinutes(rng));
    }
    arrivalMins.sort((a, b) => a - b);

    // Track per-staff sequential free cursor so NO overlapping sessions can ever happen
    const staffFreeAt: Record<DemoAccountId, number> = {
      'demo-admin': 570,
      'demo-manager': 570,
      'demo-staff-01': 570,
      'demo-staff-02': 570,
    };

    const staffDayHandlingSec: Record<DemoAccountId, number> = {
      'demo-admin': 0,
      'demo-manager': 0,
      'demo-staff-01': 0,
      'demo-staff-02': 0,
    };
    const staffDayCompleted: Record<DemoAccountId, number> = {
      'demo-admin': 0,
      'demo-manager': 0,
      'demo-staff-01': 0,
      'demo-staff-02': 0,
    };

    let dayVisitSeq = 0;
    const dateCompact = dateStr.replace(/-/g, '');

    // For today, cap completed sessions strictly before now (with 4-minute buffer)
    const todayCutoffMin = isToday ? Math.min(1225, nowMinutesIST - 4) : 1230;

    for (const rawArrivalMin of arrivalMins) {
      if (isToday && rawArrivalMin >= todayCutoffMin - 6) {
        continue;
      }

      // Choose staff member (respecting traffic share & availability)
      const preferAnu = rng() < STAFF_PROFILES[0].trafficShare;
      let staff = preferAnu ? STAFF_PROFILES[0] : STAFF_PROFILES[1];
      const otherStaff = preferAnu ? STAFF_PROFILES[1] : STAFF_PROFILES[0];

      // If preferred staff is far busier, route to the other counter
      if (staffFreeAt[staff.id] - rawArrivalMin > 18 && staffFreeAt[otherStaff.id] < staffFreeAt[staff.id]) {
        staff = otherStaff;
      }

      const purpose = weightedPick(rng, PURPOSE_WEIGHTS);
      const isPeak = isPeakHourMinute(rawArrivalMin);

      // Small realistic abandonment rate (~4.5% during peak, ~1.5% off-peak)
      const abandonChance = isPeak ? 0.048 : 0.015;
      const abandoned = rng() < abandonChance;

      dayVisitSeq += 1;
      globalTokenSeq += 1;
      const visitId = `VIS-${dateCompact}-${String(dayVisitSeq).padStart(3, '0')}`;
      const tokenNumber = `A-${String(globalTokenSeq).padStart(3, '0')}`;
      const arrivalDate = istDateMinutesToUtc(dateStr, rawArrivalMin);

      if (abandoned) {
        const leftAfterMin = 6 + rng() * 10;
        const leftDate = istDateMinutesToUtc(dateStr, rawArrivalMin + leftAfterMin);
        if (isToday && leftDate.getTime() >= nowDate.getTime() - 60_000) {
          continue;
        }
        const remarksPool = REMARKS_BY_OUTCOME['Customer Left'] ?? ['Customer left queue.'];
        const chosenRemark = remarksPool[Math.floor(rng() * remarksPool.length)] ?? 'Customer left queue.';
        interactions.push({
          visitId,
          date: dateStr,
          tokenNumber,
          staffId: staff.id,
          staffName: staff.name,
          counterId: staff.counterId,
          counterLabel: staff.counterLabel,
          arrivalTime: arrivalDate.toISOString(),
          serviceStartTime: null,
          serviceEndTime: null,
          waitingDurationSeconds: null,
          serviceDurationSeconds: null,
          totalVisitDurationSeconds: null,
          visitPurpose: purpose,
          serviceOutcome: 'Customer Left',
          purchaseStatus: NON_SALES_PURPOSES.has(purpose) ? 'NOT_APPLICABLE' : 'NOT_PURCHASED',
          purchaseAmount: null,
          unsuccessfulSaleReason: null,
          followUpRequired: false,
          followUpDate: null,
          followUpCompleted: false,
          remarks: chosenRemark,
          status: 'CUSTOMER_LEFT',
          createdAt: arrivalDate.toISOString(),
          updatedAt: leftDate.toISOString(),
        });
        if (isToday) todayVisitCounter = dayVisitSeq;
        continue;
      }

      // Compute realistic service duration (minutes) based on staff profile & purpose complexity
      const complexityFactor =
        purpose === 'Product Demonstration' || purpose === 'Complaint'
          ? 1.32
          : purpose === 'Product Purchase' || purpose === 'After-Sales Service'
            ? 1.12
            : purpose === 'Product Collection' || purpose === 'Price Enquiry'
              ? 0.72
              : 0.95;

      const serviceDurationMin = Math.max(
        2.5,
        (staff.avgServiceMin + (rng() - 0.5) * 2 * staff.serviceSpreadMin) * complexityFactor,
      );

      // Compute realistic waiting time (longer during peak rush & recent week slight increase for insight)
      const baseWaitMin = isPeak ? 4.2 + rng() * 6.5 : 1.0 + rng() * 3.2;
      const recentWaitBump = dayOffset >= -6 && isPeak ? 1.3 : 0;
      const earliestStartMin = Math.max(rawArrivalMin + baseWaitMin + recentWaitBump, staffFreeAt[staff.id] + 0.75);
      const startMin = advancePastBreaks(earliestStartMin, serviceDurationMin, staff.breaks);
      const endMin = startMin + serviceDurationMin;

      // Never exceed closing hours (20:30 = 1230) or current time for today
      if (endMin > 1230 || (isToday && endMin >= todayCutoffMin)) {
        continue;
      }

      // Cap waiting time to realistic <= 24 minutes by adjusting arrival if pushed over a break
      const effectiveArrivalMin = startMin - rawArrivalMin > 24 ? startMin - (5 + rng() * 8) : rawArrivalMin;
      const effectiveArrivalDate = istDateMinutesToUtc(dateStr, effectiveArrivalMin);
      const startDate = istDateMinutesToUtc(dateStr, startMin);
      const endDate = istDateMinutesToUtc(dateStr, endMin);

      const waitingSeconds = Math.max(15, Math.round((startDate.getTime() - effectiveArrivalDate.getTime()) / 1000));
      const serviceSeconds = Math.max(60, Math.round((endDate.getTime() - startDate.getTime()) / 1000));
      const totalSeconds = Math.max(serviceSeconds, Math.round((endDate.getTime() - effectiveArrivalDate.getTime()) / 1000));

      staffFreeAt[staff.id] = endMin;
      staffDayHandlingSec[staff.id] += serviceSeconds;
      staffDayCompleted[staff.id] += 1;

      // Determine outcome, purchase status, amount, lost reason, follow-up
      let outcome = 'Service Completed';
      let purchaseStatus: PurchaseStatus = 'NOT_APPLICABLE';
      let purchaseAmount: number | null = null;
      let unsuccessfulSaleReason: string | null = null;
      let followUpRequired = false;
      let followUpDate: string | null = null;
      let followUpCompleted = false;
      let status: InteractionSessionStatus = 'COMPLETED';

      if (NON_SALES_PURPOSES.has(purpose)) {
        purchaseStatus = 'NOT_APPLICABLE';
        if (purpose === 'Complaint') {
          outcome = rng() < 0.8 ? 'Complaint Resolved' : 'Follow-up Required';
          if (outcome === 'Follow-up Required') {
            followUpRequired = true;
            status = 'FOLLOW_UP_REQUIRED';
          }
        } else {
          outcome = 'Service Completed';
        }
      } else {
        // Sales-eligible visit
        const purposeConversionBoost =
          purpose === 'Product Purchase'
            ? 0.24
            : purpose === 'Follow-up Visit'
              ? 0.16
              : purpose === 'Product Demonstration'
                ? 0.08
                : -0.14;
        // Slight improvement in recent 14 days for business insight
        const periodBoost = dayOffset >= -14 ? 0.04 : -0.02;
        const conversionProb = Math.min(
          0.9,
          Math.max(0.18, staff.purchaseConversionBias + purposeConversionBoost + periodBoost),
        );

        if (rng() < conversionProb) {
          outcome = 'Purchased';
          purchaseStatus = 'PURCHASED';
          const rawAmount =
            staff.avgTicketMin + rng() * (staff.avgTicketMax - staff.avgTicketMin);
          // Round to nearest ₹50 for realistic Indian retail pricing
          purchaseAmount = Math.round(rawAmount / 50) * 50;
        } else {
          purchaseStatus = 'NOT_PURCHASED';
          const roll = rng();
          if (roll < 0.34) {
            outcome = 'Follow-up Required';
            followUpRequired = true;
            status = 'FOLLOW_UP_REQUIRED';
            unsuccessfulSaleReason = weightedPick(rng, LOST_REASON_WEIGHTS);
          } else if (roll < 0.54) {
            outcome = 'Enquiry Only';
          } else if (roll < 0.74) {
            outcome = 'Product Unavailable';
            unsuccessfulSaleReason = 'Product Unavailable';
            if (rng() < 0.45) {
              followUpRequired = true;
              status = 'FOLLOW_UP_REQUIRED';
            }
          } else if (roll < 0.9) {
            outcome = 'Price Concern';
            unsuccessfulSaleReason = 'Price Concern';
          } else {
            outcome = 'Customer Not Interested';
            unsuccessfulSaleReason = 'Customer Not Interested';
          }
        }
      }

      if (followUpRequired) {
        const deltaFollowUp = 2 + Math.floor(rng() * 5);
        followUpDate = addDaysToDateStr(dateStr, deltaFollowUp);
        // Older follow-ups: ~62% completed, ~38% still overdue/pending
        if (followUpDate < todayStr) {
          followUpCompleted = rng() < 0.62;
          if (followUpCompleted) {
            status = 'COMPLETED';
          }
        } else {
          followUpCompleted = false;
        }
      }

      const remarksPool = REMARKS_BY_OUTCOME[outcome] ?? REMARKS_BY_OUTCOME.Other ?? ['Counter assistance provided.'];
      const remarks = remarksPool[Math.floor(rng() * remarksPool.length)] ?? 'Counter assistance provided.';

      interactions.push({
        visitId,
        date: dateStr,
        tokenNumber,
        staffId: staff.id,
        staffName: staff.name,
        counterId: staff.counterId,
        counterLabel: staff.counterLabel,
        arrivalTime: effectiveArrivalDate.toISOString(),
        serviceStartTime: startDate.toISOString(),
        serviceEndTime: endDate.toISOString(),
        waitingDurationSeconds: waitingSeconds,
        serviceDurationSeconds: serviceSeconds,
        totalVisitDurationSeconds: totalSeconds,
        visitPurpose: purpose,
        serviceOutcome: outcome,
        purchaseStatus,
        purchaseAmount,
        unsuccessfulSaleReason,
        followUpRequired,
        followUpDate,
        followUpCompleted,
        remarks,
        status,
        createdAt: effectiveArrivalDate.toISOString(),
        updatedAt: endDate.toISOString(),
      });

      if (isToday) todayVisitCounter = dayVisitSeq;
    }

    // Record Staff Daily Activity (Shift, Breaks, Handling, Available) for both staff members
    for (const staff of STAFF_PROFILES) {
      const loginMin = 565 + Math.floor(rng() * 10); // ~09:25 - 09:35 IST
      const logoutMin = isToday ? Math.max(loginMin + 30, Math.min(1235, nowMinutesIST)) : 1225 + Math.floor(rng() * 12);
      const loginDate = istDateMinutesToUtc(dateStr, loginMin);
      const logoutDate = isToday ? null : istDateMinutesToUtc(dateStr, logoutMin);

      const loggedInSeconds = Math.max(1800, Math.round((logoutMin - loginMin) * 60));
      let breakSeconds = 0;
      for (const brk of staff.breaks) {
        if (!isToday || nowMinutesIST > brk.startMin) {
          const endM = isToday ? Math.min(nowMinutesIST, brk.endMin) : brk.endMin;
          if (endM > brk.startMin) {
            breakSeconds += Math.round((endM - brk.startMin) * 60);
          }
        }
      }
      const handlingSeconds = staffDayHandlingSec[staff.id];
      const workingExclBreak = Math.max(handlingSeconds, loggedInSeconds - breakSeconds);
      const availableSeconds = Math.max(0, workingExclBreak - handlingSeconds);

      staffActivities.push({
        id: `ACT-${dateCompact}-${staff.id}`,
        date: dateStr,
        staffId: staff.id,
        staffName: staff.name,
        counterLabel: staff.counterLabel,
        loginTime: loginDate.toISOString(),
        logoutTime: logoutDate ? logoutDate.toISOString() : null,
        loggedInSeconds,
        breakSeconds,
        handlingSeconds,
        availableSeconds,
        sessionsCompleted: staffDayCompleted[staff.id],
      });
    }
  }

  // Ensure today always has a few realistic completed interactions even if demo is opened before 09:30 IST
  const todayCompletedCount = interactions.filter(
    (r) => r.date === todayStr && (r.status === 'COMPLETED' || r.status === 'FOLLOW_UP_REQUIRED'),
  ).length;

  if (todayCompletedCount === 0) {
    const needed = 6;
    const dateCompact = todayStr.replace(/-/g, '');
    // Track per-staff reverse cursor so top-up sessions never overlap
    const staffLatestEndMs: Record<DemoAccountId, number> = {
      'demo-admin': nowDate.getTime() - 4 * 60_000,
      'demo-manager': nowDate.getTime() - 4 * 60_000,
      'demo-staff-01': nowDate.getTime() - 4 * 60_000,
      'demo-staff-02': nowDate.getTime() - 4 * 60_000,
    };
    for (let i = 0; i < needed; i += 1) {
      const staff = STAFF_PROFILES[i % 2]!;
      todayVisitCounter += 1;
      globalTokenSeq += 1;
      const serviceSec = 360 + Math.floor(rng() * 240);
      const waitSec = 120 + Math.floor(rng() * 180);
      const endMs = staffLatestEndMs[staff.id];
      const startMs = endMs - serviceSec * 1000;
      const arrivalMs = startMs - waitSec * 1000;
      staffLatestEndMs[staff.id] = startMs - 90_000;
      const endDate = new Date(endMs);
      const startDate = new Date(startMs);
      const arrivalDate = new Date(arrivalMs);
      const purchased = i % 3 !== 2;
      const amount = purchased ? Math.round((4500 + rng() * 14000) / 50) * 50 : null;

      interactions.push({
        visitId: `VIS-${dateCompact}-${String(todayVisitCounter).padStart(3, '0')}`,
        date: todayStr,
        tokenNumber: `A-${String(globalTokenSeq).padStart(3, '0')}`,
        staffId: staff.id,
        staffName: staff.name,
        counterId: staff.counterId,
        counterLabel: staff.counterLabel,
        arrivalTime: arrivalDate.toISOString(),
        serviceStartTime: startDate.toISOString(),
        serviceEndTime: endDate.toISOString(),
        waitingDurationSeconds: waitSec,
        serviceDurationSeconds: serviceSec,
        totalVisitDurationSeconds: waitSec + serviceSec,
        visitPurpose: purchased ? 'Product Purchase' : 'Product Enquiry',
        serviceOutcome: purchased ? 'Purchased' : 'Follow-up Required',
        purchaseStatus: purchased ? 'PURCHASED' : 'NOT_PURCHASED',
        purchaseAmount: amount,
        unsuccessfulSaleReason: purchased ? null : 'Price Concern',
        followUpRequired: !purchased,
        followUpDate: purchased ? null : addDaysToDateStr(todayStr, 2),
        followUpCompleted: false,
        remarks: purchased
          ? 'Completed purchase at showroom counter.'
          : 'Customer requested follow-up call with updated offer.',
        status: purchased ? 'COMPLETED' : 'FOLLOW_UP_REQUIRED',
        createdAt: arrivalDate.toISOString(),
        updatedAt: endDate.toISOString(),
      });
    }
  }

  // Add 2 current WAITING customers in queue for immediate live demonstration
  const dateCompactToday = todayStr.replace(/-/g, '');
  const waitingPurposes: readonly [string, string] = ['Product Demonstration', 'Product Purchase'];
  for (let w = 0; w < 2; w += 1) {
    todayVisitCounter += 1;
    globalTokenSeq += 1;
    const arrivedAt = new Date(nowDate.getTime() - (5 - w * 2) * 60_000);
    interactions.push({
      visitId: `VIS-${dateCompactToday}-${String(todayVisitCounter).padStart(3, '0')}`,
      date: todayStr,
      tokenNumber: `A-${String(globalTokenSeq).padStart(3, '0')}`,
      staffId: null,
      staffName: 'Unassigned',
      counterId: null,
      counterLabel: 'Waiting Queue',
      arrivalTime: arrivedAt.toISOString(),
      serviceStartTime: null,
      serviceEndTime: null,
      waitingDurationSeconds: null,
      serviceDurationSeconds: null,
      totalVisitDurationSeconds: null,
      visitPurpose: waitingPurposes[w] ?? 'Product Enquiry',
      serviceOutcome: null,
      purchaseStatus: 'NOT_APPLICABLE',
      purchaseAmount: null,
      unsuccessfulSaleReason: null,
      followUpRequired: false,
      followUpDate: null,
      followUpCompleted: false,
      remarks: 'Customer checked in at reception desk.',
      status: 'WAITING',
      createdAt: arrivedAt.toISOString(),
      updatedAt: arrivedAt.toISOString(),
    });
  }

  // Sort newest first by createdAt
  interactions.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return {
    interactions,
    staffActivities,
    nextTokenSequence: globalTokenSeq,
    todayVisitCounter,
  };
}
