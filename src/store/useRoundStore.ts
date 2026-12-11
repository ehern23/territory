import { create } from "zustand";
import type { RoundDraft, RoundPlan } from "@/domain/round";

/**
 * Where the morning round is (see components/round/script.ts for the story).
 * The page, the firefly, the lake and the camera all read this; only the
 * script writes it.
 */

export type BeatId =
  | "monday"
  | "lead"
  | "plate"
  | "saved"
  | "week"
  | "ask"
  | "month"
  | "done"
  | "win"
  | "rise"
  | "human"
  | "tended";

interface RoundStore {
  active: boolean;
  plan: RoundPlan | null;
  beat: BeatId;
  /** Counts beats shown, so a replayed beat is still a new visit. */
  visit: number;
  draft: RoundDraft | null;
  /** The first letter: approved, left for another day, or not yet answered. */
  approved: boolean | null;
  /** Follow-ups handed over, or kept. */
  trusted: boolean | null;
  /** Day of the story, as shown. */
  day: number;
  /** Booked this quarter, as a share of quota: the height of the lake. */
  booked: number;
  /** Where the quarter should be today, as a share of quota: the line on the shore. */
  pace: number;
  /** The deal whose fruit has been picked. */
  harvested: string | null;
  set: (patch: Partial<Omit<RoundStore, "set">>) => void;
}

export const ROUND_IDLE = {
  active: false,
  plan: null,
  beat: "monday" as BeatId,
  visit: 0,
  draft: null,
  approved: null,
  trusted: null,
  day: 1,
  booked: 1,
  pace: 0,
  harvested: null,
};

export const useRoundStore = create<RoundStore>((set) => ({
  ...ROUND_IDLE,
  set: (patch) => set(patch),
}));

// Development-only handle for runtime inspection.
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __round?: unknown }).__round = useRoundStore;
}
