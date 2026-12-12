import { isSellerPreview } from "@/data/profiles/preview";
import { create } from "zustand";
import type { Prospect } from "@/domain/types";
import type { PersonLead } from "@/domain/prospecting";

/**
 * People search on the client: what was found for each account this visit,
 * and the people the seller chose to put on the map (remembered per seller
 * in this browser, and restored after a reset or reload).
 */

export interface PeopleSearch {
  status: "loading" | "done" | "failed" | "unavailable";
  leads: PersonLead[];
  fetchedAt?: string;
  error?: string;
}

const KEY = "territory.people.v1";

function readTracked(): Record<string, Prospect[]> {
  if (typeof window === "undefined" || isSellerPreview()) return {};
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Record<string, Prospect[]>;
  } catch {
    return {};
  }
}

interface PeopleState {
  /** By account id, this visit. */
  searches: Record<string, PeopleSearch>;
  /** By seller profile id: prospects added from people search. */
  tracked: Record<string, Prospect[]>;
  setSearch: (accountId: string, s: PeopleSearch) => void;
  track: (profileId: string, p: Prospect) => void;
  clearSearches: () => void;
}

export const usePeopleStore = create<PeopleState>((set, get) => ({
  searches: {},
  tracked: readTracked(),
  setSearch: (accountId, search) => set((s) => ({ searches: { ...s.searches, [accountId]: search } })),
  clearSearches: () => set({ searches: {} }),
  track: (profileId, p) => {
    const list = get().tracked[profileId] ?? [];
    if (list.some((x) => x.id === p.id)) return;
    const tracked = { ...get().tracked, [profileId]: [...list, p].slice(-80) };
    set({ tracked });
    try {
      if (isSellerPreview()) return;
      window.localStorage.setItem(KEY, JSON.stringify(tracked));
    } catch {
      // Not remembered; still on the map for this visit.
    }
  },
}));
