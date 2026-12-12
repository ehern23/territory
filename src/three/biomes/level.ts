import type { BiomeId } from "./biomes";

export const tidal = (id: BiomeId) => id === "kelp" || id === "mangrove";
export function shelf(x: number, z: number) {
  return -6 + 3 * Math.sin(0.021 * x + 0.013 * z) + 2 * Math.cos(0.036 * z) + 1.4 * Math.sin(0.042 * x - 0.031 * z);
}
export function floorAt(id: BiomeId, x: number, z: number, terrain: (x: number, z: number) => number) {
  return id === "kelp" ? shelf(x, z) : id === "mangrove" ? 0 : terrain(x, z);
}
