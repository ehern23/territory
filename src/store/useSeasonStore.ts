import { create } from "zustand";
export const seasons = ["Spring", "Summer", "Autumn", "Winter"] as const;
export type Season = (typeof seasons)[number];
export const months: Record<Season, number> = { Spring: 4, Summer: 7, Autumn: 10, Winter: 1 };
const param = typeof window !== "undefined" ? new URLSearchParams(location.search).get("season") : null;
export const useSeasonStore = create<{ season: Season; surprises: boolean; eruption: boolean }>(() => ({
  season: seasons.find((s) => s.toLowerCase() === param) ?? "Summer",
  surprises: false,
  eruption: false,
}));
