import * as THREE from "three";
import type { ZoomPlan } from "@/domain/zoom";
import { LAST_STOP } from "@/domain/zoom";
import { accountApproachAzimuth, accountIds, accountPosition } from "./layout";
import { getAccountTree } from "./flora/accountTrees";
import { STEM, fruitCount, fruitRadius } from "./flora/fruitSize";
import { fruitAzimuth } from "./falcon/perches";
import { clearCaption, moviePose, stepAside, type MoviePose } from "./movieShots";
import { sky } from "./sky/skyState";

/**
 * The camera's path through the unbroken zoom: four framings, each inside the
 * last, joined into one move that never cuts. Distance closes by the same
 * proportion every second, so it feels as steady at a kilometre as at ten
 * metres, and the aim slides toward the next subject only as fast as the
 * distance closes, so that subject stays where it is on screen and grows.
 */

const TAN = Math.tan(THREE.MathUtils.degToRad(38 / 2));

export interface ZoomPath {
  stops: MoviePose[];
  /** Middle of the fruit, for the lens. */
  fruit: THREE.Vector3;
  /** From the middle of the cluster to its edge, metres. */
  reach: number;
  /** The pose at 0 (the territory) to 3 (the fruit). */
  sample: (p: number, out: MoviePose) => MoviePose;
}

/** The turn nearest `to` from `from`. */
const near = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Null while the tree is still growing, or if the deal has gone. */
export function zoomPath(plan: ZoomPlan, aspect: number, compact: boolean): ZoomPath | null {
  const model = getAccountTree(plan.accountId);
  const hang = model?.fruitHang[plan.dealId];
  if (!model || !hang) return null;
  const base = accountPosition(plan.accountId);
  const radius = fruitRadius(plan.value, plan.maturity);
  const reach = radius * (fruitCount(plan.value) > 1 ? 1.9 : 1.15);
  const fruit = base.clone().add(hang).add(new THREE.Vector3(0, -STEM - radius * 0.8, 0));

  const distance = reach / (TAN * Math.min(0.52, 0.62 * aspect));
  const [azimuth, polar] = clearestSide(plan.accountId, base, fruit, hang, distance);
  const territory = moviePose({ on: "territory" }, aspect, compact)!;
  const limb = moviePose({ on: "limb", accountId: plan.accountId, unitId: plan.unitId }, aspect, compact)!;
  // The branch is seen from the side the fruit will be, with the fruit already near the middle.
  limb.target.lerp(fruit, 0.45);
  limb.distance = Math.min(130, Math.max(limb.distance, distance * 2.6));
  limb.azimuth = azimuth;
  limb.polar = 1.36;
  const close = stepAside(clearCaption({ target: fruit.clone(), distance, polar, azimuth }, compact), aspect, true);

  const approach = accountApproachAzimuth(plan.accountId);
  const whole = moviePose({ on: "tree", accountId: plan.accountId, part: "whole", turn: 0 }, aspect, compact)!;
  // Between the way in and the side the fruit hangs on, so the view turns gently all the way.
  const half = approach + (near(approach, azimuth) - approach) * 0.5;

  const build = (swing: number) => {
    const stops = [territory, { ...whole, azimuth: half + swing }, limb, close].map((s) => ({ ...s, target: s.target.clone() }));
    for (let i = stops.length - 1; i > 0; i--) stops[i - 1].azimuth = near(stops[i].azimuth, stops[i - 1].azimuth);
    return stops;
  };
  let stops = build(0);
  for (const swing of [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6, 0.8, -0.8]) {
    const tried = build(swing);
    if (!blocked(tried, plan.accountId)) {
      stops = tried;
      break;
    }
  }
  return { stops, fruit, reach, sample: (p, out) => sampleStops(stops, p, out) };
}

export function sampleStops(stops: MoviePose[], p: number, out: MoviePose): MoviePose {
  const x = THREE.MathUtils.clamp(p, 0, LAST_STOP);
  const i = Math.min(LAST_STOP - 1, Math.floor(x));
  const f = x - i;
  const a = stops[i];
  const b = stops[i + 1];
  out.distance = Math.exp(THREE.MathUtils.lerp(Math.log(a.distance), Math.log(b.distance), f));
  out.target.copy(a.target).lerp(b.target, (a.distance - out.distance) / (a.distance - b.distance));
  const turn = f * f * (3 - 2 * f);
  out.polar = THREE.MathUtils.lerp(a.polar, b.polar, turn);
  out.azimuth = THREE.MathUtils.lerp(a.azimuth, b.azimuth, turn);
  return out;
}

/** Whether another giant stands in the camera's way, or in front of the lens, anywhere on the way in. */
function blocked(stops: MoviePose[], accountId: string) {
  const others = accountIds()
    .filter((id) => id !== accountId)
    .map((id) => {
      const p = accountPosition(id);
      const shape = getAccountTree(id)?.shape;
      return { x: p.x, z: p.z, r: shape ? Math.max(shape.crownRadii.x, shape.crownRadii.z) + 6 : 50, top: p.y + (shape?.crownTop ?? 130) + 5 };
    });
  const pose: MoviePose = { target: new THREE.Vector3(), distance: 1, polar: 1, azimuth: 0 };
  const eye = new THREE.Vector3();
  const at = new THREE.Vector3();
  for (let p = 0.35; p <= 2; p += 0.05) {
    sampleStops(stops, p, pose);
    eye.setFromSphericalCoords(pose.distance, pose.polar, pose.azimuth).add(pose.target);
    for (let k = 0; k <= (p > 0.85 ? 0.8 : 0.12); k += 0.04) {
      at.copy(eye).lerp(pose.target, k);
      if (others.some((o) => at.y < o.top && Math.hypot(at.x - o.x, at.z - o.z) < o.r)) return true;
    }
  }
  return false;
}

/** The side with the fewest leaves between lens and fruit; given a choice, one with the light from the side, which gives the fruit its form and glows in the leaves. */
function clearestSide(accountId: string, base: THREE.Vector3, fruit: THREE.Vector3, hang: THREE.Vector3, distance: number): [azimuth: number, polar: number] {
  const model = getAccountTree(accountId);
  const from = fruitAzimuth(accountId, hang);
  // Kelp has blades, not leaves, and they part on this side (see partFronds).
  if (model?.biome === "kelp") return [from, 1.5];
  const cards = model?.shape.cards ?? [];
  const eye = new THREE.Vector3();
  const on = new THREE.Vector3();
  const leaf = new THREE.Vector3();
  const sight = new THREE.Line3(fruit, eye);
  const light = Math.atan2(sky.lightDir.x, sky.lightDir.z);
  let best = Infinity;
  let pick: [number, number] = [from, 1.5];
  for (const polar of [1.5, 1.36, 1.62]) {
    for (let k = 0; k <= 9; k++) {
      for (const by of k ? [k * 0.16, -k * 0.16] : [0]) {
        eye.setFromSphericalCoords(distance, polar, from + by).add(fruit);
        const facing = Math.cos(light - (from + by));
        let score = Math.abs(by) * 1.4 + (polar === 1.5 ? 0 : 0.4) + Math.abs(facing) * 1.6;
        for (const c of cards) {
          leaf.copy(c.center).add(base);
          const r = c.size * 0.55 + 1;
          sight.closestPointToPoint(leaf, true, on);
          if (on.distanceToSquared(leaf) < r * r) score += on.distanceToSquared(fruit) < 9 ? 0.35 : on.distanceToSquared(eye) < 64 ? 5 : 2;
          if (score >= best) break;
        }
        if (score < best) {
          best = score;
          pick = [from + by, polar];
        }
      }
    }
  }
  return pick;
}
