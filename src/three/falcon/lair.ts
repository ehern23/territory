import * as THREE from "three";
import { WATERFALLS, WORLD_CENTER, fbm, mountainFactor, terrainHeight } from "../layout";
import {useBiomeStore} from "@/store/useBiomeStore";
import {tidal} from "../biomes/level";
import type { Stand } from "./perches";
import { boulder } from "./props";

/**
 * Where the Quetzalcoatlus lives. Nothing that size could roost in a tree, so
 * it has a cave high on a cliff that looks over the whole forest. The place is
 * found rather than chosen: the steepest open face, well above the trees,
 * that the opening view can see, and clear of the falls. No trees grow on it.
 */

export interface LairSite {
  /** The middle of the cave's sill, and the way its mouth faces. */
  mouth: THREE.Vector3;
  yaw: number;
  /** Where the animal stands and sleeps. */
  bed: Stand;
}

/** How far the rock stands out from the slope, so the mouth clears it. */
export const JUT = 15;
/** About where the opening view is taken from. */
const VIEW = new THREE.Vector3(-60, 190, 480);

let site: LairSite | null = null;

function slopeAt(x: number, z: number, d = 14) {
  const dx = (terrainHeight(x + d, z) - terrainHeight(x - d, z)) / (2 * d);
  const dz = (terrainHeight(x, z + d) - terrainHeight(x, z - d)) / (2 * d);
  return { dx, dz, steep: Math.hypot(dx, dz) };
}

function seen(p: THREE.Vector3) {
  const at = new THREE.Vector3();
  for (let i = 2; i < 44; i++) {
    at.copy(p).lerp(VIEW, i / 46);
    if (terrainHeight(at.x, at.z) > at.y - 4) return false;
  }
  return true;
}

export function lairSite(): LairSite {
  if (site) return site;
  const found: { x: number; z: number; y: number; yaw: number; score: number }[] = [];
  for (let x = -620; x <= 620; x += 15) {
    for (let z = -1180; z <= -560; z += 15) {
      if (mountainFactor(x, z) < 0.08) continue;
      const y = terrainHeight(x, z);
      if (y < 150 || y > 400) continue;
      const { dx, dz, steep } = slopeAt(x, z);
      if (steep < 1.4) continue;
      // Downhill, out over the forest.
      const ox = -dx / steep;
      const oz = -dz / steep;
      const tx = WORLD_CENTER.x - x;
      const tz = WORLD_CENTER.z + 200 - z;
      const toward = (ox * tx + oz * tz) / Math.hypot(tx, tz);
      if (toward < 0.62) continue;
      const wet = Math.min(...WATERFALLS.map((f) => Math.hypot(x - f.top.x, z - f.top.z)), 400);
      if (wet < 95) continue;
      const near = Math.hypot(x - VIEW.x, z - VIEW.z);
      found.push({ x, z, y, yaw: Math.atan2(ox, oz), score: Math.min(steep, 3) * 0.5 + toward - near / 500 - Math.abs(y - 275) / 200 });
    }
  }
  found.sort((a, b) => b.score - a.score);
  const make = (f: (typeof found)[number]) => new THREE.Vector3(f.x + Math.sin(f.yaw) * JUT, f.y, f.z + Math.cos(f.yaw) * JUT);
  const pick = found.slice(0, 60).find((f) => seen(make(f).add(new THREE.Vector3(0, 12, 0)))) ?? found[0] ?? { x: 0, z: -900, y: terrainHeight(0, -900), yaw: 0, score: 0 };
  const mouth = make(pick);
  site = { mouth, yaw: pick.yaw, bed: { point: mouth.clone().add(new THREE.Vector3(Math.sin(pick.yaw) * 4.5, 0.5, Math.cos(pick.yaw) * 4.5)), yaw: pick.yaw + 0.25, flex: 0 } };
  return site;
}

/**
 * Over the cave: the ground that the cave runs in under, and its sill. The
 * hillside there is the cave's roof, so nothing grows on it or lies on it
 * that could poke down into the dark.
 */
export function overCave(x: number, z: number): boolean {
  const { mouth, yaw } = lairSite();
  const dx = x - mouth.x;
  const dz = z - mouth.z;
  const out = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const across = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return out > -54 && out < 16 && Math.abs(across) < 24;
}

/** Bare rock: the face round the cave, and the drop below its sill. */
export function onLairCliff(x: number, z: number): boolean {
  const { mouth, yaw } = lairSite();
  const dx = x - mouth.x;
  const dz = z - mouth.z;
  const out = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const across = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  // Ragged at the edges, as rock shows through a wood.
  const edge = 1 + (fbm(x * 0.05, z * 0.05, 3) - 0.48) * 1.5;
  return Math.hypot(across / 46, (out - 4) / 38) < edge || overCave(x, z);
}

/**
 * The lookout: where the messenger meets the viewer. Its own front door, on
 * the sill of the cave high on the cliff, with the whole territory below. The
 * viewer is brought here rather than the messenger brought to the viewer, so
 * it always stands on real rock, at its true size.
 */
export interface Lookout {
  /** On the rock (the falcon, the Quetzalcoatlus), or null for one that hangs in the air. */
  stand: Stand | null;
  /** Where one that floats waits: just out from the lip, about level with the viewer. */
  hover: THREE.Vector3 | null;
  /** The middle of the animal as it waits there: what the camera frames. */
  subject: THREE.Vector3;
  /** Where the viewer stands: back in the cave, to one side, far enough off to see all of it. */
  eye: THREE.Vector3;
}

/** Out from the cliff, and along it (to the right, looking out). */
function lairAxes() {
  const { yaw } = lairSite();
  return { out: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), along: new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw)) };
}

/** A point of the cave: metres out from the mouth, along the cliff, and up from the sill. */
function atCave([out, along, up]: readonly [number, number, number]) {
  const { mouth } = lairSite();
  const a = lairAxes();
  return mouth.clone().addScaledVector(a.out, out).addScaledVector(a.along, along).add(new THREE.Vector3(0, up, 0));
}

/** Half the arch's width at the sill (Lair3D builds the arch round it). */
export const CAVE_WIDE = 13;

/**
 * The two great stones at the cave's mouth, in the cave's own frame (the sill
 * at the origin, opening along +Z): the sill to land on, and the foot of
 * rock below it. Lair3D draws exactly these, and the lookout stands on them.
 */
export function sillRocks(): THREE.BufferGeometry[] {
  const sill = boulder([CAVE_WIDE * 1.3, 8, 11], 3.1, { rough: 0.3, flat: 6.6, detail: 92 }).translate(-2, -6.6, -1.5);
  // One outcrop for both birds. The old perch was on the downhill side
  // of the lip, with more than a metre of rock between its feet and us.
  // Raise the crown of the same mesh and weather it back into the slope.
  const p = sill.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    if (y < -3) continue;
    const d = Math.hypot((x + 3.6) * .88, z - 3.8);
    const crown = 1 - THREE.MathUtils.smoothstep(d, 1.5, 4.2);
    p.setY(i, THREE.MathUtils.lerp(y, .88, crown * THREE.MathUtils.smoothstep(y, -3, -1)));
  }
  const foot = boulder([CAVE_WIDE * 1.5, 24, 13], 8.7, { rough: 0.42, detail: 56 }).translate(7, -20, -14);
  // The cliff foundation used to punch through the cave floor when a
  // short phone placed the camera deeper inside. Keep it under the sill.
  const base = foot.attributes.position;
  for (let i = 0; i < base.count; i++) {
    const a = Math.abs(base.getX(i));
    const y = base.getY(i);
    base.setY(i, THREE.MathUtils.lerp(Math.min(y, -.35), y, THREE.MathUtils.smoothstep(a, CAVE_WIDE - 3, CAVE_WIDE + 3)));
  }
  return [sill, foot];
}

let sillMeshes: THREE.Mesh[] | null = null;
const ray = new THREE.Raycaster();
const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * The top of the rock at a point of the sill, metres up from the mouth, found
 * by dropping a line onto the stones themselves: the sill is a boulder, flat
 * on top but rounding away toward its lip, so a fixed height leaves anything
 * standing near the edge in the air.
 */
export function sillTop(out: number, along: number): number | null {
  sillMeshes ??= sillRocks().map((g) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
  // The cave's own frame: +Z out of the mouth; "along" runs to the right looking out, which is -X.
  ray.set(new THREE.Vector3(-along, 40, out), DOWN);
  const hits = ray.intersectObjects(sillMeshes, false);
  return hits.length ? hits[0].point.y : null;
}

/**
 * Where each waits, out on the sill, and where the viewer stands: back in
 * the cave, to one side, far enough off to take the whole animal in at its
 * true size, with the valley beyond it. A Quetzalcoatlus is as tall as a
 * giraffe, so for it the viewer stands far back in the dark.
 */
const PLACES = {
  falcon: { at: [3.8, 3.6, 0], eye: [-2.95, 0.15, 1.77], middle: 0.49 },
  quetzal: { at: [4.6, 3.6, 0], eye: [-29, -1, 6.4], middle: 2.4 },
  medusa: { at: [12, 2, 6], eye: [-15, -2.5, 5], middle: 0 },
} as const;

/** Where one that stands waits: on the stone itself, its feet on the rock. */
function onSill([out, along]: readonly [number, number, number]) {
  return atCave([out, along, sillTop(out, along) ?? 0]);
}

export function shoreSeat(id:"kelp"|"mangrove") {
 return new THREE.Vector3(75,id==="kelp"?42:14,95)
}
export function lookout(kind: "falcon" | "quetzal" | "medusa", size: number): Lookout {
  const biome=useBiomeStore.getState().biome
  if(biome==="mangrove"||biome==="kelp"){
    const point=shoreSeat(biome)
    const deep=biome==="kelp"
    const eye=point.clone().add(deep?new THREE.Vector3(-3,1,28):new THREE.Vector3(-1.8,1.75,7.5))
    const subject=point.clone().add(new THREE.Vector3(0,deep?0:.49*size,0))
    return {stand:deep?null:{point,yaw:.31,flex:0},hover:deep?point:null,subject,eye}
  }
  const place = PLACES[kind];
  const point = kind === "medusa" ? atCave(place.at) : onSill(place.at);
  const eye = atCave(place.eye);
  const subject = point.clone().add(new THREE.Vector3(0, place.middle * size, 0));
  if (kind === "medusa") return { stand: null, hover: point, subject, eye };
  // Turned three-quarters toward the viewer, the valley behind it.
  const toEye = Math.atan2(eye.x - point.x, eye.z - point.z);
  return { stand: { point, yaw: toEye + 0.55, flex: 0 }, hover: null, subject, eye };
}

/**
 * The floor under a camera in the cave and just out from it. The usual rule
 * keeps the camera well clear of every slope round it, which would lift it
 * out through the roof; here the cave's own floor is the ground. Null away
 * from the lookout.
 */
export function lookoutFloor(x: number, z: number): number | null {
  if(tidal(useBiomeStore.getState().biome))return null;
  const { mouth } = lairSite();
  const { out, along } = lairAxes();
  const dx = x - mouth.x;
  const dz = z - mouth.z;
  const o = dx * out.x + dz * out.z;
  const a = dx * along.x + dz * along.z;
  if (o < -48 || o > 30 || Math.abs(a) > 24) return null;
  // Inside, and over the sill, the cave's floor; past the lip, the drop to the ground far below.
  return o < 10 ? mouth.y + 0.8 : terrainHeight(x, z) + 2;
}

/**
 * Coming into the cave, the camera is in within this long, whatever the
 * length of the scene; and the guide, which waits at the cave's mouth, flies
 * in over this long, so it arrives after the camera has passed where it waits
 * (on a phone it waits almost on the line the camera comes in along).
 */
export const CAVE_GLIDE_S = 4.45;
export const CAVE_ARRIVAL_S = 5.4;
