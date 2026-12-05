import type { AuroraMode } from "@/store/useWildlifeStore";

/**
 * When the northern lights come out. A night runs from noon to noon, so an
 * evening and the small hours after it share one roll of the dice. In "rare"
 * mode about one night in six has a display, and each display has its own
 * strength: some are a faint green arc, some fill the sky.
 */

/** Chance that a given night has a display in "rare" mode. */
export const AURORA_ODDS = 1 / 6;

/** Index of the night that contains this moment, from local hours since the epoch. */
export function nightIndex(localAbsHours: number) {
  return Math.floor((localAbsHours - 12) / 24);
}

function hash(n: number) {
  let h = (n * 2654435761) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Strength of tonight's display, 0 (none) to 1, before cloud and daylight. */
export function auroraTonight(night: number, mode: AuroraMode): number {
  if (mode === "off") return 0;
  const strength = 0.65 + 0.35 * hash(night * 31 + 7);
  if (mode === "always") return strength;
  return hash(night) < AURORA_ODDS ? strength : 0;
}
