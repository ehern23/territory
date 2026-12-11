import { useTerritoryStore } from "@/store/useTerritoryStore";
import { ROUND_IDLE, useRoundStore, type BeatId } from "@/store/useRoundStore";
import { useSkyStore } from "@/store/useSkyStore";
import { dstOffsetHours } from "@/three/sky/celestial";
import { formatMoney } from "@/domain/commercial";
import { ROUND_DAYS, exampleDraft, planRound, type RoundPlan } from "@/domain/round";
import type { MovieShot } from "@/components/demo/script";
import type { Prospect } from "@/domain/types";

/**
 * The morning round: three Mondays, a month apart, in about a minute and a
 * half.
 *
 * Day 1, Territory serves the one thing that needs doing and the seller
 * approves it. Day 8, having earned it, it asks to handle that kind of work.
 * Day 29, the work is already done, and what is left is the part only a
 * person can do. The trust is the story.
 *
 * Each beat is data: where the camera looks, where the firefly goes, what is
 * said, and what changes. A beat either runs for `seconds` or waits for an
 * answer. Nothing here sends anything: the territory is demo data, set aside
 * and put back exactly as the demo film does (see the store's `tour`).
 */

/** Where the firefly is heading, by subject; three/round/Firefly.tsx turns it into a place. */
export type FlyTo =
  | { on: "tree"; accountId: string }
  | { on: "fruit"; accountId: string; dealId: string }
  | { on: "valley" }
  | { on: "lake" }
  /** Close to the viewer, the way someone steps up to ask you something. */
  | { on: "viewer" };

/** lead: on its way. work: circling, busy. still: waiting for permission. rest: nothing left to do. */
export type FlyMood = "lead" | "work" | "still" | "rest";

export interface RoundLine {
  line: string;
  sub?: string;
}

export interface RoundBeat {
  id: BeatId;
  /** How long it runs; absent when it waits for the seller. */
  seconds?: number;
  /** Beats that share a key share one camera move. */
  shotKey: string;
  /** Length of that move. */
  shotSeconds: number;
  shot: (p: RoundPlan) => MovieShot;
  fly: (p: RoundPlan) => { to: FlyTo; mood: FlyMood };
  say: (p: RoundPlan, c: { name: string; approved: boolean; trusted: boolean }) => RoundLine;
  /** Days pass during this beat: one sweep of the sky, dawn to dawn. */
  days?: [from: number, to: number];
  cue?: { at: number; run: (p: RoundPlan) => void };
  next: BeatId | null;
}

const R = () => useRoundStore.getState();
const T = () => useTerritoryStore.getState();

const NUMBER = ["No", "One", "Two", "Three", "Four", "Five", "Six"];
const count = (n: number) => NUMBER[n] ?? String(n);
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

const onTree = (accountId: string, from: number, to: number, turn = 0): MovieShot => ({
  from: { on: "tree", accountId, part: "whole", into: "dawn", turn: turn - 0.05, close: from },
  to: { on: "tree", accountId, part: "whole", into: "dawn", turn: turn + 0.07, close: to },
});

export const ROUND_BEATS: Record<BeatId, RoundBeat> = {
  monday: {
    id: "monday",
    seconds: 6,
    shotKey: "open",
    shotSeconds: 9,
    shot: () => ({ from: { on: "territory", into: "dawn", turn: -0.1, close: 1 }, to: { on: "territory", into: "dawn", turn: -0.02, close: 0.86 } }),
    fly: () => ({ to: { on: "valley" }, mood: "lead" }),
    say: (_p, c) => ({ line: c.name ? `Good morning, ${c.name}.` : "Good morning.", sub: "It’s Monday. This is your book, and one account needs you today." }),
    next: "lead",
  },
  lead: {
    id: "lead",
    seconds: 5.4,
    shotKey: "rescue",
    shotSeconds: 34,
    shot: (p) => onTree(p.rescue.accountId, 1.12, 0.94),
    fly: (p) => ({ to: { on: "tree", accountId: p.rescue.accountId }, mood: "lead" }),
    say: (p) => ({ line: `${p.rescue.accountName} has gone quiet.`, sub: `${p.rescue.days} days. ${p.rescue.contact.first} was the last person you spoke to.` }),
    next: "plate",
  },
  plate: {
    id: "plate",
    shotKey: "rescue",
    shotSeconds: 34,
    shot: (p) => onTree(p.rescue.accountId, 1.12, 0.94),
    fly: (p) => ({ to: { on: "tree", accountId: p.rescue.accountId }, mood: "still" }),
    say: (p) => ({ line: `I’ve written to ${p.rescue.contact.first} for you.` }),
    next: "saved",
  },
  saved: {
    id: "saved",
    seconds: 5,
    shotKey: "rescue",
    shotSeconds: 34,
    shot: (p) => onTree(p.rescue.accountId, 1.12, 0.94),
    fly: (p) => ({ to: { on: "tree", accountId: p.rescue.accountId }, mood: R().approved ? "work" : "rest" }),
    say: (p, c) =>
      c.approved
        ? { line: "Saved to your drafts.", sub: "Nothing goes out without your say-so." }
        : { line: "Not today, then.", sub: `I’ll bring ${p.rescue.contact.first} back on Thursday.` },
    cue: {
      at: 0.9,
      run: (p) => {
        if (!R().approved) return;
        // A letter nobody has answered yet is a start, not a recovery: a little green, no more.
        const id = p.rescue.accountId;
        useTerritoryStore.setState((s) => ({ daysSince: { ...s.daysSince, [id]: Math.round(p.rescue.days * 0.66) } }));
        T().pulseAccount(id, "growth");
      },
    },
    next: "week",
  },
  week: {
    id: "week",
    seconds: 5,
    shotKey: "week",
    shotSeconds: 12,
    shot: () => ({ from: { on: "territory", into: "dawn", turn: -0.02, close: 0.94 }, to: { on: "territory", into: "dawn", turn: 0.1, close: 0.82 } }),
    fly: () => ({ to: { on: "valley" }, mood: "work" }),
    say: () => ({ line: "A week goes by." }),
    days: [ROUND_DAYS[0], ROUND_DAYS[1]],
    next: "ask",
  },
  ask: {
    id: "ask",
    shotKey: "week",
    shotSeconds: 12,
    shot: () => ({ from: { on: "territory", into: "dawn", turn: -0.02, close: 0.94 }, to: { on: "territory", into: "dawn", turn: 0.1, close: 0.82 } }),
    fly: () => ({ to: { on: "viewer" }, mood: "still" }),
    say: () => ({
      line: "Want me to handle follow-ups?",
      sub: "This week you approved ten and changed none. I’d only write to people you already know, and you’d see every one.",
    }),
    next: "month",
  },
  month: {
    id: "month",
    seconds: 6,
    shotKey: "month",
    shotSeconds: 16,
    shot: () => ({ from: { on: "territory", into: "dawn", turn: 0.1, close: 0.84 }, to: { on: "territory", into: "dawn", turn: 0.26, close: 0.78 } }),
    fly: () => ({ to: { on: "valley" }, mood: "work" }),
    say: () => ({ line: "Three weeks go by." }),
    days: [ROUND_DAYS[1], ROUND_DAYS[2]],
    // In the dark of the sweep, so the forest is found changed at dawn.
    cue: { at: 2.9, run: threeWeeksOn },
    next: "done",
  },
  done: {
    id: "done",
    seconds: 8.5,
    shotKey: "month",
    shotSeconds: 16,
    shot: () => ({ from: { on: "territory", into: "dawn", turn: 0.1, close: 0.84 }, to: { on: "territory", into: "dawn", turn: 0.26, close: 0.78 } }),
    fly: () => ({ to: { on: "valley" }, mood: "rest" }),
    say: (p, c) => {
      const sent = p.sent.length;
      const replied = p.sent.filter((s) => s.replied).length;
      const replies = `${count(replied)} replied.`;
      return c.trusted
        ? { line: "It’s already done.", sub: `${plural(sent, "follow-up", "follow-ups")} sent while you were selling. ${replies}` }
        : { line: "You approved every one.", sub: `${plural(sent, "follow-up", "follow-ups")}, each on your say-so. ${replies}` };
    },
    next: "win",
  },
  win: {
    id: "win",
    seconds: 6.4,
    shotKey: "win",
    shotSeconds: 8,
    shot: (p) => ({
      from: { on: "tree", accountId: p.win.accountId, part: "whole", into: "dawn", turn: -0.06, close: 0.98 },
      to: { on: "tree", accountId: p.win.accountId, part: "crown", into: "dawn", turn: 0.06, close: 0.98 },
    }),
    fly: (p) => ({ to: { on: "fruit", accountId: p.win.accountId, dealId: p.win.dealId }, mood: "lead" }),
    say: (p) => ({ line: `${p.win.accountName} signed last night.`, sub: `You closed it. ${formatMoney(p.win.value)}.` }),
    cue: {
      at: 4,
      run: (p) => {
        R().set({ harvested: p.win.dealId });
        T().pulseAccount(p.win.accountId, "fruit");
      },
    },
    next: "rise",
  },
  rise: {
    id: "rise",
    seconds: 9,
    shotKey: "lake",
    shotSeconds: 11,
    shot: () => ({ from: { on: "lake", turn: -0.1, close: 1.08 }, to: { on: "lake", turn: 0.06, close: 0.92 } }),
    fly: () => ({ to: { on: "lake" }, mood: "lead" }),
    say: () => ({ line: "The lake is your quarter.", sub: "The gold line is where you should be today. You just passed it." }),
    cue: { at: 3, run: (p) => R().set({ booked: p.quota.after / p.quota.target }) },
    next: "human",
  },
  human: {
    id: "human",
    shotKey: "human",
    shotSeconds: 30,
    shot: (p) => onTree(p.rescue.accountId, 1.06, 0.92, 0.12),
    fly: (p) => ({ to: { on: "tree", accountId: p.rescue.accountId }, mood: "still" }),
    say: (p) => ({ line: `${p.rescue.contact.first} can meet at 2.`, sub: "This is the part only you can do." }),
    next: "tended",
  },
  tended: {
    id: "tended",
    shotKey: "tended",
    shotSeconds: 26,
    shot: () => ({ from: { on: "territory", into: "dawn", turn: 0.16, close: 0.8 }, to: { on: "territory", into: "dawn", turn: 0.34, close: 0.96 } }),
    fly: () => ({ to: { on: "valley" }, mood: "rest" }),
    say: () => ({ line: "Your territory is tended.", sub: "Nothing else needs you today." }),
    next: null,
  },
};

/** The order the beats are told in. */
export const ROUND_ORDER: BeatId[] = (() => {
  const out: BeatId[] = [];
  for (let id: BeatId | null = "monday"; id; id = ROUND_BEATS[id].next) out.push(id);
  return out;
})();

/** What three weeks of follow-ups did: people who were written to are warm again, and nobody else is. */
function threeWeeksOn(p: RoundPlan) {
  const [, from, to] = ROUND_DAYS;
  useTerritoryStore.setState((s) => {
    const daysSince = { ...s.daysSince };
    for (const a of s.accounts) daysSince[a.id] = (daysSince[a.id] ?? 0) + (to - from);
    const prospectsById = { ...s.prospectsById };
    const become = (id: string, relationshipStatus: Prospect["relationshipStatus"]) => {
      if (prospectsById[id]) prospectsById[id] = { ...prospectsById[id], relationshipStatus };
    };
    for (const x of p.sent) {
      daysSince[x.accountId] = x.replied ? 1 : to - x.day;
      if (x.replied) become(x.contact.id, x.accountId === p.rescue.accountId ? "meeting" : "engaged");
    }
    daysSince[p.win.accountId] = 0;
    for (const id of s.opportunitiesById[p.win.dealId]?.stakeholderIds ?? []) become(id, "meeting");
    return { daysSince, prospectsById };
  });
}

/* ------------------------------------------------------------------------ */
/* Running it                                                                */
/* ------------------------------------------------------------------------ */

/** Just after sunrise, whatever the season does to the clock. */
export function dawnHour() {
  return 6.75 + dstOffsetHours(new Date());
}

/** `?round` opens the app on the morning round. */
export function roundRequested() {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).has("round");
}

let skyBefore: Pick<ReturnType<typeof useSkyStore.getState>, "timeMode" | "manualHours" | "weatherMode"> | null = null;

/** Begin (or begin again). False when this territory has no round to tell. */
export function startRound(): boolean {
  const t = T();
  const plan = planRound({ accounts: t.accounts }, t.commercial);
  if (!plan) return false;
  t.startDemo("round");
  const sky = useSkyStore.getState();
  skyBefore ??= { timeMode: sky.timeMode, manualHours: sky.manualHours, weatherMode: sky.weatherMode };
  useSkyStore.setState({ timeMode: "manual", manualHours: dawnHour(), weatherMode: "fair" });
  R().set({
    ...ROUND_IDLE,
    active: true,
    visit: R().visit + 1,
    plan,
    draft: R().draft?.by === "claude" ? R().draft : exampleDraft(plan.rescue),
    booked: plan.quota.before / plan.quota.target,
    pace: plan.quota.pace / plan.quota.target,
  });
  return true;
}

export function goTo(beat: BeatId) {
  // A hand on the forest holds the camera; the next beat takes it up again.
  if (T().demoPaused) T().setDemoPaused(false);
  R().set({ beat, visit: R().visit + 1 });
}

export function nextBeat() {
  const next = ROUND_BEATS[R().beat].next;
  if (next) goTo(next);
}

export function answerLetter(approved: boolean) {
  R().set({ approved });
  goTo("saved");
}

export function answerTrust(trusted: boolean) {
  R().set({ trusted });
  goTo("month");
}

/** Hand the forest back exactly as it was. */
export function endRound() {
  if (!R().active) return;
  R().set({ ...ROUND_IDLE, visit: R().visit + 1 });
  if (skyBefore) useSkyStore.setState(skyBefore);
  skyBefore = null;
  T().exitDemo();
}
