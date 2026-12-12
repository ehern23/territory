import { create } from "zustand";
import { BIOME_IDS } from "@/three/biomes/ids";
import type { BiomeId } from "@/three/biomes/biomes";

/**
 * The active biome. Remembered per browser; `?biome=redwood` overrides it.
 */

const KEY = "territory.biome.v1";

function initial(): BiomeId {
  if (typeof window === "undefined") return "mountain";
  const q = new URLSearchParams(window.location.search).get("biome") as BiomeId | null;
  if (q && BIOME_IDS.includes(q)) return q;
  try {
    const saved = window.localStorage.getItem(KEY) as BiomeId | null;
    if (saved && BIOME_IDS.includes(saved)) return saved;
  } catch {
    // Storage can be unavailable (private windows); fall back to the default.
  }
  return "mountain";
}

interface BiomeStore {
  biome: BiomeId;
  setBiome: (b: BiomeId) => void;
}

export const useBiomeStore = create<BiomeStore>((set) => ({
  biome: initial(),
  setBiome: (biome) => {
    if (!BIOME_IDS.includes(biome)) return;
    try {
      window.localStorage.setItem(KEY, biome);
    } catch {
      // Not persisted; the choice still applies for this visit.
    }
    set({ biome });
  },
}));
