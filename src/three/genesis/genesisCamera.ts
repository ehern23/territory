import * as THREE from "three";
import { WORLD_CENTER, terrainHeight } from "../layout";
import { GENESIS_SECONDS } from "./timeline";

/**
 * The camera through the genesis: one unbroken move.
 *
 * It starts high over the sea looking almost straight down, already
 * falling (it carries on the prologue's fall from space), so the plates
 * read as a map being assembled under the water and the ranges break its
 * surface below; drops toward the ranges for the eruption;
 * comes to rest a few metres above the first glade while flowers and grass
 * come up around it; lifts out as the saplings rise; and finishes on the
 * app's own establishing move (the hero frame of the flagship, then the
 * crane up to the overview). The last key is the overview itself, so the film
 * ends exactly where the app rests.
 */

/** How fast the film's camera is already falling as it opens, in octaves (natural log of distance) per second. */
export const GENESIS_FALL = -0.22;

export interface Pose {
  target: THREE.Vector3;
  distance: number;
  polar: number;
  azimuth: number;
}

export interface CameraKey extends Pose {
  t: number;
}

export interface GenesisShots {
  /** Where the app rests. */
  overview: Pose;
  /** The opening frame of the establishing move: level with the canopy, looking at the flagship. */
  hero: Pose;
  /** Base of the flagship account's tree. */
  flagship: THREE.Vector3;
}

export function genesisKeys({ overview, hero, flagship }: GenesisShots): CameraKey[] {
  const centre = new THREE.Vector3(WORLD_CENTER.x, 0, WORLD_CENTER.z + 40);
  const end = overview.azimuth;
  // The glade shot looks across the clearing, a little off the line the hero frame will take.
  const gladeAz = hero.azimuth + 0.55;
  const off = new THREE.Vector3(Math.sin(gladeAz + 1.3), 0, Math.cos(gladeAz + 1.3)).multiplyScalar(9);
  const glade = flagship.clone().add(off);
  glade.y = terrainHeight(glade.x, glade.z) + 1.0;
  return [
    { t: 0, target: centre, distance: 6000, polar: 0.3, azimuth: end + 0.3 },
    { t: 5.6, target: centre, distance: 3000, polar: 0.6, azimuth: end + 0.16 },
    { t: 10.2, target: new THREE.Vector3(centre.x, 150, centre.z - 330), distance: 1740, polar: 1.13, azimuth: end - 0.08 },
    { t: 14.5, target: glade, distance: 15, polar: 1.37, azimuth: gladeAz },
    { t: 17.3, target: flagship.clone().add(new THREE.Vector3(0, 14, 0)), distance: 86, polar: 1.12, azimuth: hero.azimuth + 0.22 },
    { t: 19.9, ...hero },
    { t: 27.2, ...overview },
  ];
}

/**
 * Monotone cubic (Fritsch-Carlson) through the keys: the move flows through
 * each key without stopping, yet never overshoots one, so the close-up cannot
 * swing through the ground and the camera dwells naturally at its lowest point.
 */
function tangents(ts: number[], vs: number[], startSlope = 0): number[] {
  const n = vs.length;
  const s: number[] = [];
  for (let i = 0; i < n - 1; i++) s.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
  const m = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    if (s[i - 1] * s[i] <= 0) continue;
    const w1 = 2 * (ts[i + 1] - ts[i]) + (ts[i] - ts[i - 1]);
    const w2 = ts[i + 1] - ts[i] + 2 * (ts[i] - ts[i - 1]);
    m[i] = (w1 + w2) / (w1 / s[i - 1] + w2 / s[i]);
  }
  // Still at the end, where it settles into the overview. It may open already moving (the fall from space
  // carries on), within the bound that keeps the first leg from overshooting.
  if (s.length) m[0] = Math.sign(startSlope) === Math.sign(s[0]) ? Math.min(Math.abs(startSlope), 2.9 * Math.abs(s[0])) * Math.sign(s[0]) : 0;
  return m;
}

function hermite(ts: number[], vs: number[], ms: number[], t: number) {
  const n = ts.length;
  if (t <= ts[0]) return vs[0];
  if (t >= ts[n - 1]) return vs[n - 1];
  let i = 0;
  while (i < n - 2 && t > ts[i + 1]) i++;
  const h = ts[i + 1] - ts[i];
  const u = (t - ts[i]) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * ms[i] + (-2 * u3 + 3 * u2) * vs[i + 1] + (u3 - u2) * h * ms[i + 1];
}

export interface GenesisPath {
  keys: CameraKey[];
  sample: (t: number, pos: THREE.Vector3, target: THREE.Vector3) => void;
}

export function genesisPath(shots: GenesisShots): GenesisPath {
  const keys = genesisKeys(shots);
  const ts = keys.map((k) => k.t);
  const channel = (pick: (k: CameraKey) => number, startSlope = 0) => {
    const vs = keys.map(pick);
    const ms = tangents(ts, vs, startSlope);
    return (t: number) => hermite(ts, vs, ms, t);
  };
  const tx = channel((k) => k.target.x);
  const ty = channel((k) => k.target.y);
  const tz = channel((k) => k.target.z);
  // Distance moves in octaves, so the long drop keeps an even pace.
  const dist = channel((k) => Math.log(k.distance), GENESIS_FALL);
  const polar = channel((k) => k.polar);
  const az = channel((k) => k.azimuth);
  return {
    keys,
    sample(t, pos, target) {
      const tt = Math.min(Math.max(t, 0), GENESIS_SECONDS);
      target.set(tx(tt), ty(tt), tz(tt));
      const d = Math.exp(dist(tt));
      pos.setFromSphericalCoords(d, polar(tt), az(tt)).add(target);
      // Never in the ground: close to it only where the shot is close.
      const ground = terrainHeight(pos.x, pos.z) + Math.min(8, 2.4 + d * 0.03);
      if (pos.y < ground) pos.y = ground;
    },
  };
}
