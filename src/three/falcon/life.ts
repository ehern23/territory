import type { Rng } from "@/lib/random";
import type { FalconFlight, Prey } from "@/store/useFalconStore";
import type { GuideKind } from "./body";

/**
 * What the messenger does with its day when nobody needs a letter carried.
 * The hours give it a shape (hunt, rest, hunt again, sleep) and chance fills
 * it in, so no two visits find it doing the same thing in the same order.
 * The hour is the valley's own, so moving the sky's clock moves its day too.
 */

export type Mood = "hunt" | "rest" | "sleep";

interface Stretch {
  from: number;
  mood: Mood;
}

/** Each day starts at midnight with whatever the last stretch was. */
const DAY: Record<GuideKind, Stretch[]> = {
  // Up with the light, fishing through the morning; a long rest at noon; out
  // again for dinner until dusk.
  quetzal: [
    { from: 7.2, mood: "hunt" },
    { from: 11.4, mood: "sleep" },
    { from: 13.8, mood: "hunt" },
    { from: 19.5, mood: "sleep" },
  ],
  falcon: [
    { from: 5.8, mood: "hunt" },
    { from: 10.6, mood: "rest" },
    { from: 14.8, mood: "hunt" },
    { from: 18.6, mood: "rest" },
    { from: 20.4, mood: "sleep" },
  ],
  // It glows, so the night is its own: slow and low by day, abroad after dark.
  medusa: [
    { from: 5.5, mood: "rest" },
    { from: 11.5, mood: "sleep" },
    { from: 14, mood: "rest" },
    { from: 17.5, mood: "hunt" },
  ],
};

/** What it is about at this hour. `off` shifts the whole day a little, so it is never to the minute. */
export function moodAt(kind: GuideKind, hours: number, off = 0): Mood {
  const h = (((hours - off) % 24) + 24) % 24;
  const day = DAY[kind];
  let mood = day[day.length - 1].mood;
  for (const s of day) if (h >= s.from) mood = s.mood;
  return mood;
}

export interface Ground {
  /** Where prey can be taken, at the height to take it. */
  water: { x: number; y: number; z: number }[];
  land: { x: number; y: number; z: number }[];
  accounts: string[];
  /** Accounts with something for the seller: it keeps coming back to these. */
  wanted: string[];
}

export interface Act {
  flight: FalconFlight;
  /** Seconds to stay once it is there. */
  stay: number;
}

const tail = (f: FalconFlight | null) => (f ? JSON.stringify(f.to) : "");

/** Something to do next, given its mood and what it did last. */
export function nextAct(kind: GuideKind, mood: Mood, ground: Ground, rng: Rng, last: FalconFlight | null, still = false): Act {
  if (mood === "sleep") return { flight: { to: { at: "home" }, eyes: "asleep", easy: true }, stay: Infinity };
  for (let tries = 0; ; tries++) {
    const act = roll(kind, mood, ground, rng, still);
    // Never the same place twice running; and it is hungry after flying, not after eating.
    const repeat = tail(act.flight) === tail(last) || (act.flight.to.at === "strike" && last?.to.at === "strike");
    if (!repeat || tries > 7) return act;
  }
}

function roll(kind: GuideKind, mood: Mood, ground: Ground, rng: Rng, still: boolean): Act {
  const tree = () => (ground.wanted.length && rng.chance(0.55) ? rng.pick(ground.wanted) : rng.pick(ground.accounts));
  const perch = (stay: [number, number]): Act => ({ flight: { to: { at: "tree", accountId: tree(), spot: rng.int(0, 3) }, eyes: "forest", easy: true }, stay: rng.range(...stay) });
  const circle = (): Act => ({ flight: { to: { at: "soar", accountId: rng.chance(0.4) ? tree() : null }, easy: true }, stay: rng.range(14, 32) });
  if (!ground.accounts.length) return { flight: { to: { at: "soar", accountId: null }, easy: true }, stay: 20 };
  // With motion reduced it only ever sits somewhere.
  if (still) return kind === "quetzal" ? { flight: { to: { at: "home" }, eyes: "forest" }, stay: 60 } : perch([45, 80]);
  const r = rng.next();
  if (mood === "rest") return r < 0.8 ? perch([25, 60]) : circle();
  if (r < 0.42) {
    const fishing = ground.water.length > 0 && (kind === "medusa" || rng.chance(kind === "quetzal" ? 0.65 : 0.4));
    const spots = fishing ? ground.water : ground.land;
    if (spots.length) {
      const prey: Prey = kind === "medusa" ? "motes" : fishing ? "fish" : kind === "quetzal" ? "raptor" : "rabbit";
      const { x, y, z } = rng.pick(spots);
      // The meal is eaten on the wing, going round.
      return { flight: { to: { at: "strike", x, y, z, prey }, easy: true }, stay: rng.range(9, 18) };
    }
  }
  if (kind !== "quetzal" && r > 0.72) return perch([16, 38]);
  return circle();
}
