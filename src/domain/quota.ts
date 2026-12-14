import type { Bookings } from "./history";

/**
 * The seller's number: how much of this quarter's quota is booked, and how
 * that compares with where the quarter says they should be by today.
 *
 * Quota and bookings are demo data, like every dollar in the territory. They
 * are worked out, not stored, so every seller has a believable quarter that
 * stays the same on every visit: the quota is a tenth of the book's potential
 * (a round number, as quotas are), and bookings run a little ahead of or
 * behind an even pace, by an amount fixed for that seller and quarter. They
 * only grow as the quarter goes on.
 */

export interface Quarter {
  /** "Q4" */
  label: string;
  year: number;
  start: Date;
  /** The first moment of the next quarter. */
  end: Date;
  /** How much of the quarter has gone, 0 to 1. */
  elapsed: number;
  /** Whole days left, counting today. */
  daysLeft: number;
}

export interface QuotaStanding {
  quarter: Quarter;
  target: number;
  booked: number;
  /** Booked as a share of quota (can pass 1). */
  share: number;
  /** Where an even quarter would stand today, as a share of quota. */
  pace: number;
  /** Booked minus where an even quarter would be today, in dollars. */
  vsPace: number;
}

const DAY = 86_400_000;

export function quarterOf(now: Date): Quarter {
  const q = Math.floor(now.getMonth() / 3);
  const start = new Date(now.getFullYear(), q * 3, 1);
  const end = new Date(now.getFullYear(), q * 3 + 3, 1);
  const elapsed = Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / (end.getTime() - start.getTime())));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.max(0, Math.round((end.getTime() - today.getTime()) / DAY));
  return { label: `Q${q + 1}`, year: now.getFullYear(), start, end, elapsed, daysLeft };
}

/** Two significant figures: a quota is a round number. */
export function roundMoney(v: number): number {
  if (v <= 0) return 0;
  const step = 10 ** (Math.floor(Math.log10(v)) - 1);
  return Math.round(v / step) * step;
}

/** 0 to 1, the same every time for the same words. */
function unit(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

/** How far ahead of (above 1) or behind (below 1) an even pace this seller runs this quarter. */
export const PACE_RANGE = [0.8, 1.15] as const;

export function quotaStanding(input: { sellerId: string; potential: number; now: Date; bookings?: Bookings }): QuotaStanding | null {
  const target = roundMoney(input.potential * 0.1);
  if (target <= 0) return null;
  const quarter = quarterOf(input.now);
  const form = PACE_RANGE[0] + (PACE_RANGE[1] - PACE_RANGE[0]) * unit(`${input.sellerId}:${quarter.year}${quarter.label}`);
  const credited = Object.values(input.bookings ?? {})
    .filter((win) => win.at >= quarter.start.getTime() && win.at < quarter.end.getTime())
    .reduce((sum, win) => sum + win.amount, 0);
  const booked = Math.round(target * quarter.elapsed * form) + credited;
  return {
    quarter,
    target,
    booked,
    share: booked / target,
    pace: quarter.elapsed,
    vsPace: booked - target * quarter.elapsed,
  };
}
