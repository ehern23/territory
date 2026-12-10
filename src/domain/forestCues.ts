import type { Signal, SignalType } from "./types";
import { recencyFactor } from "./intel";

/**
 * How the outside world shows in an account's corner of the forest. Health
 * already drives the canopy (density and leaf colour), and headwinds such as
 * layoffs count against health, so they read there. These cues add the rest,
 * one meaning each, so the forest stays legible:
 *
 * - `flush`: fresh light-green growth at the crown tips. Recent buying intent
 *   (funding, a vendor evaluation, a new executive, an acquisition, an AI or
 *   platform initiative, a hiring push) in the last few weeks. Hiring alone
 *   is not enough: large companies always have open roles.
 * - `chorus`: songbirds perched in the crown and birdsong near it. Follows
 *   flush, plus a little for other good news and for any healthy, active account.
 * - `hush`: the glade goes quiet: fewer animals and no birds. The account is
 *   going cold (a month or more without a touch and nothing new outside).
 *
 * All three are 0-1 and change slowly; the renderer eases toward them.
 */
export interface ForestCues {
  flush: number;
  chorus: number;
  hush: number;
  /** Plain-language reasons, for the panel. */
  reasons: string[];
}

export interface CueInput {
  signals: Signal[];
  /** Days since the seller last touched the account. */
  daysSince: number;
  /** Account health 0-100. */
  health: number;
  now: number;
}

const DAY = 86_400_000;
const STRENGTH = { strong: 1, moderate: 0.45, weak: 0.1 } as const;

/**
 * Kinds of news that mean someone may be about to buy. Everything else that is
 * good news (launches, partnerships, results, leaders' posts) is momentum: it
 * adds a little birdsong but no new growth, because large companies publish
 * it every week.
 */
export const BUYING_INTENT: ReadonlySet<SignalType> = new Set<SignalType>([
  "funding",
  "vendor-evaluation",
  "executive-change",
  "acquisition",
  "ai-initiative",
  "platform-migration",
  "finance-transformation",
  "developer-productivity",
  "hiring-surge",
  "engineering-hub",
  "competitive-displacement",
]);

/** Fresh buying intent below this raises no new growth; at FLUSH_FULL the crown is in full flush. */
export const FLUSH_FROM = 0.5;
export const FLUSH_FULL = 1.8;

/** Signals newer than this can raise new growth. */
export const FLUSH_WINDOW_DAYS = 45;
/** The account is going cold after this many days without a touch… */
export const COLD_AFTER_DAYS = 30;

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

function smoothstep(a: number, b: number, v: number) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function age(s: Signal, now: number): number {
  const t = Date.parse(s.date);
  return Number.isFinite(t) ? Math.max(0, (now - t) / DAY) : Infinity;
}

export function forestCues({ signals, daysSince, health, now }: CueInput): ForestCues {
  let intent = 0;
  let momentum = 0;
  let headwind = 0;
  let best: Signal | null = null;
  let bestV = 0;
  for (const s of signals) {
    const a = age(s, now);
    if (a > FLUSH_WINDOW_DAYS) continue;
    const v = STRENGTH[s.strength] * recencyFactor(a, 14);
    if (s.sentiment === "negative") headwind += v;
    else if (s.sentiment === "neutral") continue;
    else if (BUYING_INTENT.has(s.type)) {
      intent += v;
      if (v > bestV) {
        bestV = v;
        best = s;
      }
    } else momentum += v;
  }
  // One strong, fresh buying signal starts new growth; two or three bring a full flush. A headwind takes the shine off.
  const flush = clamp01(smoothstep(FLUSH_FROM, FLUSH_FULL, intent) - headwind * 0.35);

  const cold = smoothstep(COLD_AFTER_DAYS - 6, COLD_AFTER_DAYS + 30, daysSince);
  const hush = clamp01(cold * (1 - flush * 1.2) + (health < 30 ? 0.25 : 0));

  const lively = clamp01((health - 40) / 50);
  const chorus = clamp01((0.15 + 0.7 * flush + 0.15 * clamp01(momentum)) * (0.5 + 0.5 * lively) * (1 - hush));

  const reasons: string[] = [];
  if (flush >= 0.15 && best) reasons.push(`New growth: ${best.title}`);
  if (headwind > 0.3) reasons.push("Headwinds in the news weigh on health");
  if (hush >= 0.4) reasons.push(`Quiet glade: ${daysSince} days without a touch`);
  return { flush, chorus, hush, reasons };
}

/** Perched songbirds in an account's crown for a chorus level (0 when hushed). */
export function perchedBirds(chorus: number, max = 6): number {
  if (chorus < 0.12) return 0;
  return Math.max(1, Math.min(max, Math.round(chorus * max)));
}

/** Multiplier on a glade's ground animals: a cold account's glade empties out. */
export function gladeLife(hush: number): number {
  return 1 - 0.8 * clamp01(hush);
}
