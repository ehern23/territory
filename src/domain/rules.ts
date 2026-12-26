import { hashString } from "@/lib/random";
import type { ChoreKind } from "./day";

/**
 * The few choices behind a morning's letters that Territory may learn to make
 * differently. Everything else about the day is fixed. Each has bounds, and
 * nothing here can send a letter or skip the seller's yes.
 */
export interface Rules {
  /** The follow-up wording to lean on, or null to give all three an even turn. */
  opening: number | null;
  /** Days without a word before a follow-up is suggested. */
  followUpAfter: number;
  /** The most of each kind in one morning. 0 means one morning in three, so there is always something to learn from. */
  most: Record<MixKind, number>;
  /** Letters without their middle paragraph. */
  short: boolean;
  greeting: string;
  /** A line above the seller's name, or none. */
  signoff: string;
}
export type MixKind = Exclude<ChoreKind, "news">;
export type Patch = Partial<Omit<Rules, "most">> & { most?: Partial<Record<MixKind, number>> };

export const DEFAULT_RULES: Rules = {
  opening: null,
  followUpAfter: 10,
  most: { "follow-up": 3, meeting: 1, hello: 1 },
  short: false,
  greeting: "Hi",
  signoff: "",
};

/** What each follow-up wording offers, in a few words. In the order the letters are written (see letter.ts). */
export const OPENINGS = ["one small test", "a short plan", "one team, two weeks"] as const;
export const WAITS = [7, 10, 14, 18, 21] as const;
export const MIX_KINDS: readonly MixKind[] = ["follow-up", "meeting", "hello"];
export const MOST_OF: Record<MixKind, number> = { "follow-up": 4, meeting: 2, hello: 2 };
/** Only greetings and sign-offs on these lists can be picked up, so nothing personal in an edit is ever kept. */
export const GREETINGS = ["Hi", "Hey", "Hello", "Dear", "Good morning"] as const;
export const SIGNOFFS = ["Best", "Thanks", "Many thanks", "Thank you", "Cheers", "Regards", "Best regards", "Kind regards", "All the best"] as const;

export function withPatch(rules: Rules, patch: Patch): Rules {
  return { ...rules, ...patch, most: { ...rules.most, ...patch.most } };
}

/** The same number all day, different the next. */
const turnOf = (seed: string) => hashString(`turn:${seed}`);

/**
 * Which wording the i-th follow-up of the day gets. All three take turns by
 * date, not by how much is at stake, so their results can be compared fairly.
 * A favourite takes two in three; the others share the rest and can still win.
 */
export function openingFor(rules: Pick<Rules, "opening">, seed: string, i: number): number {
  const turn = turnOf(seed);
  const n = OPENINGS.length;
  if (rules.opening === null) return (i + turn) % n;
  if ((i + turn) % 3 !== 0) return rules.opening;
  return (rules.opening + 1 + (Math.floor(turn / 3) % (n - 1))) % n;
}

export function mostOf(rules: Pick<Rules, "most">, kind: MixKind, seed: string): number {
  return rules.most[kind] || (turnOf(`${kind}:${seed}`) % 3 === 0 ? 1 : 0);
}
