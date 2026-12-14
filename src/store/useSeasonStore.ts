import { create } from "zustand";
export const seasons = ["Spring", "Summer", "Autumn", "Winter"] as const;
export type Season = (typeof seasons)[number];
export const months: Record<Season, number> = { Spring: 4, Summer: 7, Autumn: 10, Winter: 1 };
const param = typeof window !== "undefined" ? new URLSearchParams(location.search).get("season") : null;
export function seasonMix(phase: number) {
  const t = Math.max(0, Math.min(3, phase));
  const w = (n: number) => Math.max(0, 1 - Math.abs(t - n));
  return { spring: w(0), summer: w(1), autumn: w(2), winter: w(3) };
}
const initial = seasons.find((s) => s.toLowerCase() === param) ?? "Summer";
export const useSeasonStore = create<{
  phase: number;
  setPhase: (v: number) => void;
  season: Season;
  surprises: boolean;
  eruption: boolean;
}>((set) => ({
  season: initial,
  phase: seasons.indexOf(initial),
  setPhase: (v) => {
    if (!Number.isFinite(v)) return;
    const phase = Math.max(0, Math.min(3, v));
    set({ phase, season: seasons[Math.round(phase)] });
  },
  surprises: false,
  eruption: false,
}));
