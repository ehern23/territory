import { createRng } from "@/lib/random";
import { accept, learner, NO_LEARNING, propose, rulesOf, type Learner, type Learning, type Outcome, type Suggestion } from "./learning";
import { DEFAULT_RULES, mostOf, openingFor, type MixKind, type Rules } from "./rules";

/**
 * A made-up quarter or two for a made-up seller, run through the real learning
 * code, to see whether it finds what is really there and leaves alone what
 * isn't. The market knows which letters it answers; the learner has to work it
 * out from the replies, as it would have to from real ones.
 */
export interface Market {
  /** How often each kind is answered. */
  kinds: Record<MixKind, number>;
  /** Added for each follow-up wording. */
  openings: readonly [number, number, number];
  /** Added for a follow-up at 21 days instead of 7. */
  patience: number;
}

export const MARKETS = {
  /** One wording, and asking for the meeting, really do work better. */
  wording: { kinds: { "follow-up": 0.2, meeting: 0.34, hello: 0.14 }, openings: [-0.05, 0.16, -0.05], patience: 0 },
  /** Nothing makes any difference. Every change made here is a mistake. */
  nothing: { kinds: { "follow-up": 0.2, meeting: 0.2, hello: 0.2 }, openings: [0, 0, 0], patience: 0 },
} satisfies Record<string, Market>;

const START = Date.UTC(2026, 0, 5, 9);
const DAY = 86_400_000;

export interface PracticeOptions {
  seed: number;
  weeks: number;
  market: Market;
  /** Quiet accounts that come due for a follow-up each working day. */
  due?: number;
  learn?: boolean;
  /** Hold the second loop still, to see what it adds. */
  fixed?: Learner;
  /** From this week the market is a different one. */
  shift?: { week: number; market: Market };
}

export interface PracticeResult {
  log: Learning;
  rules: Rules;
  weeks: { sent: number; worked: number; /** The chance of an answer the rules earned that week, without the luck. */ rate: number }[];
  changes: { week: number; title: string; undo: boolean }[];
}

const clamp = (v: number) => Math.min(0.95, Math.max(0.01, v));

export function practise({ seed, weeks, market, due = 4, learn = true, fixed, shift }: PracticeOptions): PracticeResult {
  let log = NO_LEARNING;
  const out: PracticeResult = { log, rules: DEFAULT_RULES, weeks: [], changes: [] };
  for (let w = 0; w < weeks; w++) {
    const m = shift && w >= shift.week ? shift.market : market;
    const week = { sent: 0, worked: 0, rate: 0 };
    const rules = rulesOf(log);
    const rows: Suggestion[] = [];
    for (let d = 0; d < 5; d++) {
      const at = START + (w * 7 + d) * DAY;
      const day = `${seed}:${w}:${d}`;
      const rng = createRng(seed * 7919 + w * 131 + d * 17);
      const plan: { kind: MixKind; days: number; opening?: number }[] = [];
      const follow = Math.min(due, mostOf(rules, "follow-up", day));
      for (let i = 0; i < follow; i++) plan.push({ kind: "follow-up", days: Math.round(rules.followUpAfter + rng.next() * 16), opening: openingFor(rules, day, i) });
      for (const kind of ["meeting", "hello"] as const) for (let i = 0; i < mostOf(rules, kind, day); i++) plan.push({ kind, days: 3 });
      plan.slice(0, 6).forEach((p, i) => {
        const patience = p.kind === "follow-up" ? (m.patience * (Math.min(21, p.days) - 14)) / 14 : 0;
        const chance = clamp(m.kinds[p.kind] + (p.opening === undefined ? 0 : m.openings[p.opening]) + patience);
        const outcome: Outcome = rng.next() < chance ? (p.kind === "meeting" ? "meeting" : "reply") : "none";
        week.sent++;
        week.rate += chance;
        if (outcome !== "none") week.worked++;
        rows.push({ id: `${day}:${i}`, at: at + i * 60_000, account: `practice-${i}`, person: `practice-${i}`, answer: "yes", outcome, ...p });
      });
    }
    week.rate /= Math.max(1, week.sent);
    out.weeks.push(week);
    log = { ...log, suggestions: [...log.suggestions, ...rows].slice(-1000) };
    if (!learn) continue;
    const now = START + (w * 7 + 5) * DAY;
    const next = propose(log, now, fixed ?? learner(log));
    if (!next) continue;
    log = accept(log, next, now);
    out.changes.push({ week: w + 1, title: next.title, undo: !!next.undoes });
  }
  return { ...out, log, rules: rulesOf(log) };
}
