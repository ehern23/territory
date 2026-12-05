import { create } from "zustand";

/**
 * Who lives in the forest, and whether the northern lights may come out.
 * Both are remembered per browser; `?fauna=cretaceous` and `?aurora=always`
 * override them for a visit (handy for demos and screenshots).
 */

export type FaunaId = "modern" | "cretaceous" | "alien";
export type AuroraMode = "rare" | "always" | "off";

export const FAUNA_ORDER: FaunaId[] = ["modern", "cretaceous", "alien"];

export const FAUNA: Record<FaunaId, { name: string; tagline: string; swatch: [string, string] }> = {
  modern: { name: "Today", tagline: "The animals this forest supports today", swatch: ["#7a5a3a", "#5f7f4a"] },
  cretaceous: { name: "Cretaceous", tagline: "Late Cretaceous North America, 68 million years ago", swatch: ["#8a6a3a", "#3f6a52"] },
  alien: { name: "Alien", tagline: "Drifting jellyfish, sky octopi and glowing things", swatch: ["#3a2a7a", "#22c5b8"] },
};

export const AURORA_MODES: { id: AuroraMode; label: string }[] = [
  { id: "rare", label: "Rare" },
  { id: "always", label: "Every clear night" },
  { id: "off", label: "Off" },
];

const FAUNA_KEY = "territory.fauna.v1";
const AURORA_KEY = "territory.aurora.v1";

function read<T extends string>(key: string, param: string, allowed: readonly T[], fallback: T): T {
  if (typeof window === "undefined") return fallback;
  const q = new URLSearchParams(window.location.search).get(param) as T | null;
  if (q && allowed.includes(q)) return q;
  try {
    const saved = window.localStorage.getItem(key) as T | null;
    if (saved && allowed.includes(saved)) return saved;
  } catch {
    // Storage can be unavailable (private windows); fall back to the default.
  }
  return fallback;
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Not persisted; the choice still applies for this visit.
  }
}

interface WildlifeStore {
  fauna: FaunaId;
  aurora: AuroraMode;
  setFauna: (f: FaunaId) => void;
  setAurora: (a: AuroraMode) => void;
}

export const useWildlifeStore = create<WildlifeStore>((set) => ({
  fauna: read(FAUNA_KEY, "fauna", FAUNA_ORDER, "modern"),
  aurora: read(AURORA_KEY, "aurora", ["rare", "always", "off"] as const, "rare"),
  setFauna: (fauna) => {
    write(FAUNA_KEY, fauna);
    set({ fauna });
  },
  setAurora: (aurora) => {
    write(AURORA_KEY, aurora);
    set({ aurora });
  },
}));
