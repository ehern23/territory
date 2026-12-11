import * as THREE from "three";
import type { MovieFrame, MovieShot } from "@/components/demo/script";
import { LAKE, WORLD_CENTER, accountApproachAzimuth, accountIds, accountPosition } from "./layout";
import { getAccountTree } from "./flora/accountTrees";

/**
 * Camera framings for the demo film. The script names its subject ("the
 * flagship's crown", "this limb", "that fruit"); this turns the name into a
 * pose in the real forest, for whatever screen it is playing on.
 *
 * Captions sit across the foot of the frame, so every subject is composed a
 * little above centre, more so on a phone where the caption takes more room.
 */

export interface MoviePose {
  target: THREE.Vector3;
  distance: number;
  polar: number;
  azimuth: number;
}

const FOV = 38;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

/** Standing in the west, looking east: into the light just after sunrise. */
const DAWN = -1.28;

/**
 * Looking toward the dawn at one tree, from the angle nearest to it that no
 * other giant stands in the way of.
 */
function dawnSide(accountId: string, distance: number): number {
  const at = accountPosition(accountId);
  const others = accountIds()
    .filter((id) => id !== accountId)
    .map((id) => {
      const r = getAccountTree(id)?.shape.crownRadii;
      return { p: accountPosition(id), r: (r ? Math.max(r.x, r.z) : 60) + 22 };
    });
  for (const off of [0, 0.2, -0.2, 0.4, -0.4, 0.6, 0.8, 1]) {
    const a = DAWN + off;
    const dx = Math.sin(a);
    const dz = Math.cos(a);
    const clear = others.every(({ p, r }) => {
      const along = THREE.MathUtils.clamp((p.x - at.x) * dx + (p.z - at.z) * dz, 0, distance + 40);
      return along === 0 || Math.hypot(p.x - at.x - dx * along, p.z - at.z - dz * along) > r;
    });
    if (clear) return a;
  }
  return DAWN + 0.4;
}

/** Distance at which a box of this size fills the frame. */
function fit(width: number, height: number, aspect: number) {
  return Math.max(height / 2 / TAN, width / 2 / (TAN * aspect));
}

/** Lower the aim so the subject sits above the caption. */
function clearCaption(pose: MoviePose, compact: boolean, amount = 1) {
  pose.target.y -= TAN * pose.distance * (compact ? 0.3 : 0.15) * amount;
  return pose;
}

function territory(frame: Extract<MovieFrame, { on: "territory" }>, aspect: number): MoviePose {
  const portrait = aspect < 0.9;
  // The overview the app rests in, without the sideways shift it makes for
  // the territory panel (the film hides the panels).
  return {
    target: new THREE.Vector3(WORLD_CENTER.x, portrait ? 40 : 90, WORLD_CENTER.z - (portrait ? 110 : 40)),
    distance: (portrait ? 1560 : aspect < 1.3 ? 1400 : 1290) * (frame.close ?? 1),
    polar: portrait ? 1.3 : 1.44,
    azimuth: (frame.into === "dawn" ? DAWN : 0.05) + (frame.turn ?? 0),
  };
}

function tree(frame: Extract<MovieFrame, { on: "tree" }>, aspect: number, compact: boolean): MoviePose | null {
  const model = getAccountTree(frame.accountId);
  if (!model) return null;
  const base = accountPosition(frame.accountId);
  const { crownTop, crownCenter, crownRadii } = model.shape;
  const spread = Math.max(crownRadii.x, crownRadii.z);
  const close = frame.close ?? 1;
  const facing = frame.into === "dawn" ? dawnSide(frame.accountId, fit(spread * 2.3, crownTop * 1.22, aspect)) : accountApproachAzimuth(frame.accountId);
  const azimuth = facing + (frame.turn ?? 0);

  if (frame.part === "crown") {
    const distance = fit(spread * 2.5, crownRadii.y * 2.5, aspect) * close;
    return clearCaption({ target: base.clone().add(crownCenter), distance, polar: 1.3, azimuth }, compact);
  }

  const whole = fit(spread * 2.3, crownTop * 1.22, aspect) * 1.04;
  if (frame.part === "rise") {
    // Level with the surrounding treetops, looking across at the trunk as it
    // goes on up past them: the start of the move that shows how tall it is.
    return clearCaption({ target: base.clone().add(new THREE.Vector3(0, crownTop * 0.5, 0)), distance: whole * close, polar: 1.5, azimuth }, compact, 0.6);
  }
  return clearCaption({ target: base.clone().add(new THREE.Vector3(0, crownTop * 0.47, 0)), distance: whole * close, polar: 1.36, azimuth }, compact);
}

function limb(frame: Extract<MovieFrame, { on: "limb" }>, aspect: number, compact: boolean): MoviePose | null {
  const model = getAccountTree(frame.accountId);
  if (!model) return null;
  const index = frame.unitId ? model.limbIds.indexOf(frame.unitId) : -1;
  const f = model.shape.limbs[index];
  if (!f) return tree({ on: "tree", accountId: frame.accountId, part: "crown", turn: frame.turn, close: frame.close }, aspect, compact);
  const base = accountPosition(frame.accountId);
  const distance = Math.max(f.length * 2.3, 40) * (aspect < 0.9 ? 1.3 : 1) * (frame.close ?? 1);
  return clearCaption(
    { target: base.clone().add(f.centroid), distance, polar: 1.3, azimuth: Math.atan2(f.outward.x, f.outward.z) + 0.75 + (frame.turn ?? 0) },
    compact,
  );
}

function fruit(frame: Extract<MovieFrame, { on: "fruit" }>, aspect: number, compact: boolean): MoviePose | null {
  const model = getAccountTree(frame.accountId);
  if (!model) return null;
  const hang = frame.opportunityId ? model.fruitHang[frame.opportunityId] : undefined;
  if (!hang) return tree({ on: "tree", accountId: frame.accountId, part: "crown", close: frame.close }, aspect, compact);
  const base = accountPosition(frame.accountId);
  const approach = accountApproachAzimuth(frame.accountId);
  // From outside the crown, looking in at the fruit, turned toward the side the film has been on.
  const out = Math.atan2(hang.x, hang.z);
  const azimuth = approach + Math.atan2(Math.sin(out - approach), Math.cos(out - approach)) * 0.65;
  const distance = (aspect < 0.9 ? 64 : 52) * (frame.close ?? 1);
  return clearCaption({ target: base.clone().add(hang).add(new THREE.Vector3(0, -4, 0)), distance, polar: 1.42, azimuth }, compact);
}

/** The lake from the east, where the trees stand back, high enough to see its whole shore. */
function lake(frame: Extract<MovieFrame, { on: "lake" }>, aspect: number, compact: boolean): MoviePose {
  const distance = fit(LAKE.radius * 2.9, LAKE.radius * 1.9, aspect) * (frame.close ?? 1);
  return clearCaption({ target: new THREE.Vector3(LAKE.x, LAKE.level, LAKE.z), distance, polar: 0.9, azimuth: 1.6 + (frame.turn ?? 0) }, compact, 0.5);
}

/**
 * Set the subject to the right of the words (wide screens only, where they
 * sit in a column on the left). On a phone the words are underneath.
 */
export function besideWords(pose: MoviePose, aspect: number): MoviePose {
  if (aspect < 1.1) return pose;
  const shift = TAN * pose.distance * aspect * 0.3;
  pose.target.x -= Math.cos(pose.azimuth) * shift;
  pose.target.z += Math.sin(pose.azimuth) * shift;
  return pose;
}

export function moviePose(frame: MovieFrame, aspect: number, compact: boolean): MoviePose | null {
  switch (frame.on) {
    case "territory":
      return territory(frame, aspect);
    case "lake":
      return lake(frame, aspect, compact);
    case "tree":
      return tree(frame, aspect, compact);
    case "limb":
      return limb(frame, aspect, compact);
    case "fruit":
      return fruit(frame, aspect, compact);
  }
}

/** Both ends of a scene's move, or null while the trees are still growing. */
export function resolveMovieShot(shot: MovieShot, aspect: number, compact: boolean): { from: MoviePose; to: MoviePose } | null {
  const from = moviePose(shot.from, aspect, compact);
  const to = moviePose(shot.to, aspect, compact);
  if (!from || !to) return null;
  // Turn the short way round between the two ends.
  to.azimuth = from.azimuth + Math.atan2(Math.sin(to.azimuth - from.azimuth), Math.cos(to.azimuth - from.azimuth));
  return { from, to };
}

/** The pose `k` of the way from one end to the other. Distance moves in octaves, so a long zoom keeps an even pace. */
export function mixPose(a: MoviePose, b: MoviePose, k: number, out: MoviePose): MoviePose {
  out.target.copy(a.target).lerp(b.target, k);
  out.distance = Math.exp(THREE.MathUtils.lerp(Math.log(a.distance), Math.log(b.distance), k));
  out.polar = THREE.MathUtils.lerp(a.polar, b.polar, k);
  out.azimuth = THREE.MathUtils.lerp(a.azimuth, b.azimuth, k);
  return out;
}
