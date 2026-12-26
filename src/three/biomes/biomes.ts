import { generateTree, type TreeParams, type TreeShape } from "../flora/generateTree";
import { generateConifer } from "../flora/generateConifer";
import { fbm, lakeDistance, riverAt, riverWidthAt } from "../layout";
import type { seededRng } from "@/lib/random";
import type { BarkKind } from "../scans";

/**
 * Biomes: the kind of forest the territory grows in. A biome is data: the
 * species of the wild forest and where each grows, how thick the floor
 * cover is, how hazy the air is, and how the account giants are shaped. The
 * scene reads the active biome, so adding one is mostly adding an entry here.
 *
 * Coastal worlds use dedicated ribbon and prop-root batches in TidalWorld.
 */

import { BIOME_IDS } from "./ids";
import { useBiomeStore } from "@/store/useBiomeStore";
export type BiomeId = typeof BIOME_IDS[number];
export function activeBiome(){return BIOMES[useBiomeStore.getState().biome]}

export interface Species {
  name: string;
  kind: "broadleaf" | "conifer";
  /** Needle cards instead of leaf clusters. */
  needles?: boolean;
  /** Which scanned bark, and the colour it is tinted to. */
  barkKind?: BarkKind;
  bark?: string;
  /** Leathery evergreen leaves instead of beech and oak. */
  leaves?: "laurel";
  /**
   * Leaf colour relative to the shared health palette. The wild forest leans
   * olive, as real woodland does in sun, and each species keeps its own green,
   * so the account trees are the clearest green in the valley.
   */
  tint: [number, number, number];
  shape: () => TreeShape;
}

export interface PickContext {
  rng: ReturnType<typeof seededRng>;
  x: number;
  y: number;
  z: number;
  /** How mountainous the place is, 0-1. */
  mf: number;
  /** Clearing / meadow openness nearby, 0-1. */
  open: number;
}

export interface Biome {
  id: BiomeId;
  name: string;
  tagline: string;
  available: boolean;
  /** Two colours for the picker swatch. */
  swatch: [string, string];
  species: Species[];
  pick: (c: PickContext, sp: Record<string, number>) => number;
  /** Multipliers on the forest floor layers. */
  cover: { grass: number; ferns: number; flowers: number; pebbles: number; saplings: number };
  /** Ferns and saplings on open ground too (0-1), where another forest would have lawn. */
  understory?: number;
  /** Fallen logs and stumps, against the mountain forest's. */
  deadfall?: number;
  /** Extra haze (0-1), added to the weather's. */
  haze: number;
  /** How readily the air under the trees shows the light, against the mountain forest's (see world/airLight). */
  air?: number;
  /** Overrides on the account giants' growth habit. */
  accountHabit: Partial<TreeParams>;
}

export function limbs(n: number) {
  return Array.from({ length: n }, (_, i) => ({ weight: 0.55 + (0.45 * ((i * 7) % 5)) / 4 }));
}

function smoothstep(v: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function nearStream(x: number, z: number, margin: number) {
  if (lakeDistance(x, z) < 1 + margin / 90) return true;
  const r = riverAt(x, z);
  return r.d < riverWidthAt(r.river, r.f) + margin;
}

/* ------------------------------------------------------------------------ */
/* Mountain forest                                                           */
/* ------------------------------------------------------------------------ */

const MOUNTAIN_SPECIES: Species[] = [
  { name: "maple", kind: "broadleaf", tint: [1.3, 1.0, 0.8], shape: () => generateTree({ seed: 9101, height: 34, trunkRadius: 1.2, limbs: limbs(5), spread: 1.05, depth: 1, cardSize: 5.8, leafDensity: 1.4 }) },
  { name: "poplar", kind: "broadleaf", tint: [1.42, 1.12, 0.66], shape: () => generateTree({ seed: 9202, height: 46, trunkRadius: 1.0, limbs: limbs(7), spread: 0.42, upright: 1.9, depth: 1, cardSize: 5.0, leafDensity: 1.6, clearBole: 0.12 }) },
  { name: "hornbeam", kind: "broadleaf", tint: [1.18, 0.96, 0.78], shape: () => generateTree({ seed: 9303, height: 26, trunkRadius: 0.9, limbs: limbs(4), spread: 1.0, upright: 1.05, depth: 1, cardSize: 4.8, leafDensity: 1.4 }) },
  { name: "oak", kind: "broadleaf", tint: [1.08, 0.82, 0.66], shape: () => generateTree({ seed: 9404, height: 30, trunkRadius: 1.9, limbs: limbs(7), spread: 1.5, upright: 0.62, lean: 1.7, depth: 1, cardSize: 6.4, leafDensity: 1.5, clearBole: 0.22 }) },
  { name: "birch", kind: "broadleaf", barkKind: "pale", bark: "#cfc8ba", tint: [1.66, 1.24, 0.6], shape: () => generateTree({ seed: 9505, height: 30, trunkRadius: 0.55, limbs: limbs(5), spread: 0.62, upright: 1.35, lean: 1.3, depth: 1, cardSize: 3.8, leafDensity: 1.6, clearBole: 0.35 }) },
  { name: "willow", kind: "broadleaf", tint: [1.5, 1.16, 0.72], shape: () => generateTree({ seed: 9606, height: 22, trunkRadius: 1.3, limbs: limbs(6), spread: 1.15, upright: 1.05, lean: 1.5, depth: 2, cardSize: 3.2, leafDensity: 0.95, clearBole: 0.25, droop: 1 }) },
  { name: "spruce", kind: "conifer", needles: true, barkKind: "pine", bark: "#6a5a4e", tint: [0.92, 0.86, 0.84], shape: () => generateConifer({ seed: 7101, height: 40, trunkRadius: 0.95, width: 0.25, cardSize: 3.6, density: 1.1 }) },
  { name: "fir", kind: "conifer", needles: true, barkKind: "pine", bark: "#6a5a4e", tint: [0.84, 0.84, 0.9], shape: () => generateConifer({ seed: 7202, height: 28, trunkRadius: 0.7, width: 0.3, cardSize: 3.0, density: 1.1 }) },
  { name: "pine", kind: "conifer", needles: true, barkKind: "pine", bark: "#80604c", tint: [1.2, 1.0, 0.74], shape: () => generateTree({ seed: 9707, height: 44, trunkRadius: 1.0, limbs: limbs(5), spread: 0.8, upright: 0.75, depth: 1, cardSize: 4.2, leafDensity: 1.3, clearBole: 0.62 }) },
];

function pickMountain({ rng, x, y, z, mf, open }: PickContext, sp: Record<string, number>) {
  // Conifers take over as the ground climbs; broadleaf keeps the valley.
  const coniferP = 0.12 + mf * 0.6 + smoothstep(y, 60, 240) * 0.75 + (fbm(x * 0.004 + 9, z * 0.004, 2) - 0.5) * 0.7;
  if (rng.next() < Math.min(0.97, Math.max(0, coniferP))) {
    // Pines on the lower, warmer slopes; spruce and fir higher up.
    if (y < 260 && rng.chance(0.3)) return sp.pine;
    return rng.chance(0.55) ? sp.spruce : sp.fir;
  }
  // Willows lean over the water.
  if (nearStream(x, z, 26) && rng.chance(0.6)) return sp.willow;
  // Birches stand in pale groves.
  if (fbm(x * 0.006 + 31, z * 0.006 - 12, 2) > 0.6 && rng.chance(0.75)) return sp.birch;
  // Broad oaks hold the edges of clearings.
  if ((open > 0.15 || fbm(x * 0.005 - 7, z * 0.005 + 17, 2) > 0.64) && rng.chance(0.55)) return sp.oak;
  if (rng.chance(0.08)) return sp.poplar;
  return rng.chance(0.6) ? sp.maple : sp.hornbeam;
}

/* ------------------------------------------------------------------------ */
/* Redwood grove                                                             */
/* ------------------------------------------------------------------------ */

const REDWOOD_SPECIES: Species[] = [
  { name: "redwood", kind: "conifer", needles: true, barkKind: "redwood", bark: "#7d5d4a", tint: [1.02, 0.94, 0.78], shape: () => generateConifer({ seed: 8101, height: 68, trunkRadius: 2.6, width: 0.17, cardSize: 4.6, density: 1.15, firstWhorl: 0.48, flare: 0.8 }) },
  { name: "young redwood", kind: "conifer", needles: true, barkKind: "redwood", bark: "#7d5d4a", tint: [1.12, 1.0, 0.78], shape: () => generateConifer({ seed: 8202, height: 46, trunkRadius: 1.5, width: 0.21, cardSize: 3.8, density: 1.1, firstWhorl: 0.36, flare: 0.5 }) },
  { name: "douglas fir", kind: "conifer", needles: true, barkKind: "pine", bark: "#6b574a", tint: [0.88, 0.86, 0.86], shape: () => generateConifer({ seed: 8303, height: 50, trunkRadius: 1.3, width: 0.25, cardSize: 3.8, density: 1.05, firstWhorl: 0.3 }) },
  { name: "tanoak", kind: "broadleaf", leaves: "laurel", tint: [1.12, 0.88, 0.7], shape: () => generateTree({ seed: 8404, height: 20, trunkRadius: 0.8, limbs: limbs(5), spread: 1.1, upright: 1.0, lean: 1.6, depth: 1, cardSize: 4.2, leafDensity: 1.4 }) },
  { name: "bay laurel", kind: "broadleaf", leaves: "laurel", tint: [1.02, 0.84, 0.62], shape: () => generateTree({ seed: 8505, height: 16, trunkRadius: 0.9, limbs: limbs(6), spread: 1.25, upright: 0.9, lean: 1.8, depth: 1, cardSize: 3.8, leafDensity: 1.5, clearBole: 0.15 }) },
];

function pickRedwood({ rng, y, mf }: PickContext, sp: Record<string, number>) {
  // Redwoods own the valley floor and the fog belt; fir takes the high ground,
  // and tanoak and bay laurel fill the understorey between the giants.
  if (y > 320 || mf > 0.6) return rng.chance(0.8) ? sp["douglas fir"] : sp["young redwood"];
  const r = rng.next();
  if (r < 0.42) return sp.redwood;
  if (r < 0.66) return sp["young redwood"];
  if (r < 0.78) return sp["douglas fir"];
  return rng.chance(0.6) ? sp.tanoak : sp["bay laurel"];
}

/* ------------------------------------------------------------------------ */
/* Registry                                                                  */
/* ------------------------------------------------------------------------ */

export const BIOMES: Record<BiomeId, Biome> = {
  mountain: {
    id: "mountain",
    name: "Mountain forest",
    tagline: "Mixed woodland in a high valley, under jagged peaks",
    available: true,
    swatch: ["#2f5a2c", "#a9c8e4"],
    species: MOUNTAIN_SPECIES,
    pick: pickMountain,
    cover: { grass: 1, ferns: 1.15, flowers: 1, pebbles: 1, saplings: 0.8 },
    understory: 0.14,
    haze: 0,
    accountHabit: {},
  },
  redwood: {
    id: "redwood",
    name: "Redwood grove",
    tagline: "Coast redwoods in the fog, the tallest trees on Earth",
    available: true,
    swatch: ["#7a3a24", "#5a7a5a"],
    species: REDWOOD_SPECIES,
    pick: pickRedwood,
    cover: { grass: 0.35, ferns: 2.3, flowers: 0.35, pebbles: 0.7, saplings: 1 },
    understory: 0.55,
    deadfall: 2,
    haze: 0.35,
    air: 1.2,
    // Account giants grow tall and narrow, crowns held high like old redwoods.
    accountHabit: { spread: 0.78, upright: 1.45, clearBole: 0.42 },
  },
  mangrove: {
    id: "mangrove",
    name: "Mangrove",
    tagline: "Stilt roots over warm tidal water",
    available: true,
    swatch: ["#3d6a4a", "#6fb6b0"],
    species: MOUNTAIN_SPECIES,
    pick: pickMountain,
    cover: { grass: 0.2, ferns: 0.4, flowers: 0.2, pebbles: 0.2, saplings: 0 },
    haze: 0.28,
    air: 0.55,
    accountHabit: {spread:1.34,clearBole:0.19,upright:0.82},
  },
  kelp: {
    id: "kelp",
    name: "Kelp forest",
    tagline: "Swaying kelp, shafts of light, schools of silver fish",
    available: true,
    swatch: ["#1f4a52", "#6aa8a0"],
    species: MOUNTAIN_SPECIES,
    pick: pickMountain,
    cover: { grass: 0, ferns: 0, flowers: 0, pebbles: 1, saplings: 0 },
    haze: 0.6,
    accountHabit: {spread:0.59,clearBole:0.14,upright:1.3,trunkRadius:1.1,depth:2,cardSize:3,leafDensity:.62},
  },
};

export const BIOME_ORDER: BiomeId[] = [...BIOME_IDS];

export function speciesIndex(biome: Biome) {
  return Object.fromEntries(biome.species.map((s, i) => [s.name, i])) as Record<string, number>;
}
