import * as THREE from "three";
import { FINISHED, SEA_LEVEL, SINK_DEPTH, seaLevel, type GenesisFrame, type GenesisMode } from "./timeline";

/**
 * The genesis as the renderer sees it: a handful of shared uniforms, bound by
 * reference into the terrain, ground cover, forest, water and post shaders
 * (the same way `floraGlobals` is), and the live clock the camera reads.
 *
 * At rest every value is the finished territory, so a material that binds
 * these costs a few multiplies once the film is over.
 */

export const genesis = {
  mode: "off" as GenesisMode,
  /** Absolute start of the ocean shared with the prologue, in milliseconds. */
  swellEpoch: null as number | null,
  /** Seconds along the film. */
  t: 0,
  /** True from the first frame of the film until its last. */
  running: false,
  frame: { ...FINISHED } as GenesisFrame,
};

export const genesisUniforms = {
  /** x plates, y rise, z heat, w soil. */
  uGenEarth: { value: new THREE.Vector4(1, 1, 0, 1) },
  /** x life, y eruption strength, z eruption age, w 1 while the film runs. */
  uGenLife: { value: new THREE.Vector4(1, 0, 1, 0) },
  uGenVolcano: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
  /** Where growth spreads from: the flagship's glade (xz). */
  uGenOrigin: { value: new THREE.Vector2() },
  uGenForest: { value: 1 },
  uGenWater: { value: 1 },
  uGenFlowers: { value: 1 },
  uGenBloom: { value: 0 },
  uGenGrass: { value: 1 },
  uGenFerns: { value: 1 },
  uGenPebbles: { value: 1 },
  uGenVeil: { value: 0 },
  /** x metres the crust still sits low, y the sea's level, z 1 while the sea is there. */
  uGenSea: { value: new THREE.Vector3(0, SEA_LEVEL, 0) },
};

/**
 * Where a point of the ground stands while the film runs, as the terrain's
 * vertex shader puts it (Terrain.tsx keeps the same formula): its relief
 * grows in turn round the ring of ranges, and the whole block rises from the
 * sea floor. Anything built into the ground (the cave) follows it with this.
 */
export function genesisGroundY(x: number, z: number, finalY: number, f: GenesisFrame): number {
  const turn = 0.5 + 0.5 * Math.sin(Math.atan2(x, z + 120) * 2 + 0.7);
  const wait = turn * 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(x * 0.0043 + 1) * Math.sin(z * 0.0037 + 2));
  const e = Math.min(1, Math.max(0, f.rise * 1.7 - wait * 0.7));
  const rise = Math.max(e * e * (3 - 2 * e), 0.03);
  return finalY * rise - f.sink * SINK_DEPTH;
}

/** Copy a frame of the film into the uniforms. */
export function applyGenesisFrame(f: GenesisFrame, running: boolean) {
  const u = genesisUniforms;
  u.uGenEarth.value.set(f.plates, f.rise, f.heat, f.soil);
  u.uGenLife.value.set(f.life, f.erupt, f.eruptAge, running ? 1 : 0);
  u.uGenForest.value = f.forest;
  u.uGenWater.value = f.water;
  u.uGenFlowers.value = f.flowers;
  u.uGenBloom.value = f.bloom;
  u.uGenGrass.value = f.grass;
  u.uGenFerns.value = f.ferns;
  u.uGenPebbles.value = f.rocks;
  u.uGenVeil.value = f.veil;
  // The water fades only once it has drained away below the land.
  u.uGenSea.value.set(running ? f.sink * SINK_DEPTH : 0, seaLevel(f.sea), running ? Math.min(1, f.sea * 4) : 0);
}

/**
 * Growth of one plant from the stage value `u` (0-1) and its own threshold
 * (0-1): each waits its turn, then springs up past full size and settles.
 * `spread` is how much of the stage the wave takes to cross all thresholds.
 */
export const GEN_GROW_GLSL = /* glsl */ `
float genGrow(float u, float threshold, float spread) {
  if (u >= 1.0) return 1.0;
  float x = clamp((u * (1.0 + spread) - threshold * spread) / 0.34, 0.0, 1.0) - 1.0;
  return max(0.0, 1.0 + 2.3 * x * x * x + 1.3 * x * x);
}
float genHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
`;

/** The wild forest's own order: outward from the valley floor up into the ranges, a tree at a time. */
export const GEN_FOREST_GLSL = /* glsl */ `
uniform float uGenForest;
${GEN_GROW_GLSL}
float genForestGrow(vec2 xz) {
  if (uGenForest >= 1.0) return 1.0;
  float far = clamp(length(xz - vec2(0.0, -160.0)) / 1900.0, 0.0, 1.0);
  return genGrow(uGenForest, far * 0.55 + genHash(floor(xz * 0.37)) * 0.45, 1.6);
}
`;

/**
 * Plates. One holds the valley; six more close in on it from every side, and
 * the boundary between them is the ring of ranges, so the mountains go up
 * exactly where the plates meet.
 */
export const GEN_PLATE_GLSL = /* glsl */ `
#define GEN_PLATES 7
const vec2 GEN_SEED[GEN_PLATES] = vec2[GEN_PLATES](
  vec2(0.0, -120.0), vec2(2150.0, -320.0), vec2(1180.0, 1760.0), vec2(-1260.0, 1700.0),
  vec2(-2180.0, -260.0), vec2(-1120.0, -2020.0), vec2(1220.0, -1960.0));
/** Nearest plate to a rest position (x), and the distance to its edge (y). */
vec2 genPlate(vec2 xz) {
  // Coastlines, not ruled lines.
  vec2 p = xz + 95.0 * vec2(sin(xz.y * 0.0041 + 1.3) + 0.5 * sin(xz.y * 0.0113), sin(xz.x * 0.0046 + 2.1) + 0.5 * sin(xz.x * 0.0127));
  float best = 1e9; float second = 1e9; float id = 0.0;
  for (int i = 0; i < GEN_PLATES; i++) {
    float d = distance(p, GEN_SEED[i]);
    if (d < best) { second = best; best = d; id = float(i); }
    else if (d < second) { second = d; }
  }
  return vec2(id, (second - best) * 0.5);
}
/** How far plate id still has to travel, for plates progress k (0-1). */
vec2 genPlateShift(float id, float k) {
  if (k >= 1.0) return vec2(0.0);
  // The valley's plate arrives first, from the viewer's side; the rest follow round the ring.
  float start = id < 0.5 ? 0.0 : 1.0 + 0.35 * (id - 1.0);
  float a = clamp((k * 5.4 - start) / 2.65, 0.0, 1.0);
  float e = 1.0 - pow(1.0 - a, 4.0);
  int i = int(id + 0.5);
  vec2 dir = i == 0 ? vec2(0.0, 1.0) : normalize(GEN_SEED[i] - GEN_SEED[0]);
  // They come in from just out of sight, under the sea, rather than from over the horizon.
  return dir * 1100.0 * (1.0 - e);
}
`;
