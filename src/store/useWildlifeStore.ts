import { create } from "zustand";

/**
 * Who lives in the forest, how many of them, and whether the northern
 * lights may come out. All are remembered per browser; `?fauna=cretaceous`,
 * `?abundance=1` and `?aurora=always` override them for a visit (handy for
 * demos and screenshots).
 */

export type FaunaId = "modern" | "cretaceous" | "alien";
export type AuroraMode = "rare" | "always" | "off";

export const FAUNA_ORDER: FaunaId[] = ["modern", "cretaceous", "alien"];

export const FAUNA: Record<FaunaId, { name: string; tagline: string }> = {
  modern: { name: "Today", tagline: "The animals this forest supports today" },
  cretaceous: { name: "Cretaceous", tagline: "Late Cretaceous North America, 68 million years ago" },
  alien: { name: "Alien", tagline: "Drifting jellyfish, sky octopi and glowing things" },
};

export const AURORA_MODES: { id: AuroraMode; label: string }[] = [
  { id: "rare", label: "Rare" },
  { id: "always", label: "Every clear night" },
  { id: "off", label: "Off" },
];

const FAUNA_KEY = "territory.fauna.v1";
const ABUNDANCE_KEY = "territory.abundance.v1";

/** How much life by default: the middle of the slider, the cast as designed. */
export const DEFAULT_ABUNDANCE = 0.5;

/** A word for an abundance level, for the slider and its label. */
export function abundanceLabel(a: number): string {
  if (a <= 0.001) return "Empty";
  if (a < 0.25) return "Sparse";
  if (a < 0.45) return "Quiet";
  if (a <= 0.55) return "Natural";
  if (a < 0.8) return "Lively";
  return "Abundant";
}

/**
 * How many of each animal to place, against the cast as designed: none at 0,
 * as designed at the middle, and up to `max` times as many at the top.
 */
export function abundanceFactor(a: number, max = 2.5): number {
  const v = Math.max(0, Math.min(1, a));
  return v <= 0.5 ? v * 2 : 1 + (v - 0.5) * 2 * (max - 1);
}

function readAbundance(): number {
  if (typeof window === "undefined") return DEFAULT_ABUNDANCE;
  const parse = (raw: string | null) => {
    if (raw === null || raw.trim() === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : null;
  };
  const q = parse(new URLSearchParams(window.location.search).get("abundance"));
  if (q !== null) return q;
  try {
    return parse(window.localStorage.getItem(ABUNDANCE_KEY)) ?? DEFAULT_ABUNDANCE;
  } catch {
    return DEFAULT_ABUNDANCE;
  }
}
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
  /** 0 (no wildlife) to 1 (abundant); 0.5 is the cast as designed. */
  abundance: number;
  setFauna: (f: FaunaId) => void;
  setAbundance: (a: number) => void;
  setAurora: (a: AuroraMode) => void;
}

export const useWildlifeStore = create<WildlifeStore>((set) => ({
  fauna: read(FAUNA_KEY, "fauna", FAUNA_ORDER, "modern"),
  aurora: read(AURORA_KEY, "aurora", ["rare", "always", "off"] as const, "rare"),
  abundance: readAbundance(),
  setFauna: (fauna) => {
    write(FAUNA_KEY, fauna);
    set({ fauna });
  },
  setAbundance: (a) => {
    // Ten steps: the cast changes in noticeable increments, not on every pixel of a drag.
    const abundance = Math.round(Math.max(0, Math.min(1, a)) * 10) / 10;
    write(ABUNDANCE_KEY, String(abundance));
    set({ abundance });
  },
  setAurora: (aurora) => {
    write(AURORA_KEY, aurora);
    set({ aurora });
  },
}));
