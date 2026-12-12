import { create } from "zustand";
import type { Draft } from "@/domain/letter";

/** What the viewer has answered during the guided tour, and the letter they were shown. Nothing here outlives the tour. */
interface TourStore {
  /** Send the letter? null until answered. */
  approved: boolean | null;
  /** Let Territory handle follow-ups? null until answered. */
  trusted: boolean | null;
  /** A letter Claude wrote for this seller, when live drafting is configured. */
  draft: Draft | null;
  draftFor: string | null;
  set: (patch: Partial<Omit<TourStore, "set">>) => void;
}

export const useTourStore = create<TourStore>((set) => ({
  approved: null,
  trusted: null,
  draft: null,
  draftFor: null,
  set: (patch) => set(patch),
}));
