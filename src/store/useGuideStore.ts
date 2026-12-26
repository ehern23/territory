import { create } from "zustand";
import type { MovieShot } from "@/components/demo/script";
import { useTerritoryStore } from "./useTerritoryStore";

/**
 * When something else is leading: the falcon on arrival and while the seller
 * works through their day, or the unbroken zoom. (The guided tour keeps its own place in the territory store.)
 * The panels stand aside, the trees wait, and the camera takes its framing
 * from here.
 */

export type GuideStage = "arrival" | "day" | "zoom";

interface GuideStore {
  stage: GuideStage | null;
  /** The camera move under way. A new object starts a new move; null leaves the camera alone. */
  shot: { move: MovieShot; seconds: number } | null;
  /** Vertical space above the current caption, as a fraction of the viewport. */
  captionTop?: number;
  set: (patch: Partial<Pick<GuideStore, "stage" | "shot" | "captionTop">>) => void;
}

export const useGuideStore = create<GuideStore>((set) => ({
  stage: null,
  shot: null,
  set: (patch) => set(patch),
}));

/** Someone else is leading: the tour, the arrival or the day. */
export const guided = () => useTerritoryStore.getState().demo.active || useGuideStore.getState().stage !== null;

export function useGuided(): boolean {
  const tour = useTerritoryStore((s) => s.demo.active);
  const stage = useGuideStore((s) => s.stage !== null);
  return tour || stage;
}
