import * as THREE from "three";
import type { Perch } from "@/store/useFalconStore";
import { WORLD_CENTER, accountApproachAzimuth, accountIds, accountPosition, riverAt } from "../layout";
import { getAccountTree } from "../flora/accountTrees";
import { floraGlobals } from "../flora/floraMaterials";
import type { TreeShape } from "../flora/generateTree";

/**
 * Places the messenger can be. A bird stands on wood: every perch is a point
 * on a real branch, thick enough to hold it and level enough to grip, never a
 * spot among the leaves. (An account that has gone cold drops its leaves, and
 * a bird that stood on them was left standing on air.)
 */

const UP = new THREE.Vector3(0, 1, 0);

/** Somewhere to stand, in the world. */
export interface Stand {
  point: THREE.Vector3;
  /** The way to face: across the branch, as a bird does. */
  yaw: number;
  /** How much this part of the tree moves in the wind. */
  flex: number;
}

export interface PerchWish {
  /** Only on this limb. */
  limb?: number | null;
  /** In plain view from the film's side, or tucked in among the leaves. */
  hidden?: boolean;
  /** Near this point of the tree (tree-local) rather than high in the crown. */
  near?: THREE.Vector3;
  /** Which of the good places to take: 0 the best, 1 the next… */
  choice?: number;
}

/** Thinner than this and it would bend under the bird. */
const SLIMMEST = 0.16;

/** The best place on a tree to stand, tree-local; null when it has no wood to offer. */
export function branchPerch(shape: TreeShape, azimuth: number, wish: PerchWish = {}): Stand | null {
  const side = new THREE.Vector3(Math.sin(azimuth), 0, Math.cos(azimuth));
  const along = new THREE.Vector3(side.z, 0, -side.x);
  const { crownCenter: c, crownRadii: r } = shape;
  const tan = new THREE.Vector3();
  const rel = new THREE.Vector3();
  const found: { p: THREE.Vector3; tan: THREE.Vector3; radius: number; flex: number; score: number }[] = [];
  for (const b of shape.branches) {
    if (b.level === 0) continue;
    if (wish.limb !== undefined && wish.limb !== null && b.limb !== wish.limb) continue;
    for (let i = 1; i < b.points.length - 1; i++) {
      const radius = b.radii[i];
      if (radius < SLIMMEST) break;
      tan.subVectors(b.points[i + 1], b.points[i - 1]).normalize();
      const slope = Math.abs(tan.y);
      if (slope > 0.72) continue;
      const p = b.points[i];
      rel.subVectors(p, c);
      const out = rel.dot(side) / Math.max(1, r.x, r.z);
      const high = rel.y / Math.max(1, r.y);
      let score = -slope * 0.5 - Math.max(0, radius - 1.1) * 0.5;
      if (wish.near) score -= p.distanceTo(wish.near) * 0.12 - out * 0.4;
      else if (wish.hidden) score -= Math.abs(high - 0.1) * 0.8 + Math.hypot(rel.x / r.x, rel.z / r.z) * 0.5;
      else score += high * 0.9 + out * 0.8;
      found.push({ p, tan: tan.clone(), radius, flex: b.flex[i], score });
    }
  }
  found.sort((x, y) => y.score - x.score);
  // Leaves in front of it: between the best of them, take the one that can be seen (or can't).
  const best = found.slice(0, 48).map((f) => {
    let veiled = 0;
    for (const card of shape.cards) {
      rel.subVectors(card.center, f.p);
      const ahead = rel.dot(side);
      if (ahead < -card.size * 0.2 || ahead > 46) continue;
      const reach = card.size * 0.42 + 0.8;
      const across = rel.dot(along);
      const up = rel.y - 1.2;
      if (across * across + up * up < reach * reach) veiled++;
    }
    return { ...f, score: f.score + (wish.hidden ? Math.min(6, veiled) * 0.12 : -Math.min(6, veiled) * 0.3) };
  });
  best.sort((x, y) => y.score - x.score);
  const distinct: typeof best = [];
  for (const f of best) if (distinct.every((d) => d.p.distanceTo(f.p) > 9)) distinct.push(f);
  const take = distinct[Math.min(wish.choice ?? 0, distinct.length - 1)];
  if (!take) return null;
  // Square to the branch, on whichever side looks out of the tree.
  const face = new THREE.Vector3(take.tan.z, 0, -take.tan.x).normalize();
  if (face.dot(side) < 0) face.negate();
  // The top of the wood, not its middle; a sloping branch is thicker measured straight up.
  const top = take.radius / Math.max(0.55, Math.sqrt(1 - take.tan.y * take.tan.y));
  return { point: take.p.clone().addScaledVector(UP, top * 0.96), yaw: Math.atan2(face.x, face.z), flex: take.flex };
}

/**
 * Where an eagle builds (tree-local): the highest fork strong enough for a
 * nest, which rests in the angle between two branches on the thicker one.
 */
export function crookOf(shape: TreeShape): THREE.Vector3 | null {
  let best: { p: THREE.Vector3; score: number } | null = null;
  for (const b of shape.branches) {
    if (b.level === 0 || b.points.length < 3 || b.radii[0] < 0.3) continue;
    const fork = b.points[0];
    // The wood it grows from carries the weight.
    let under: { p: THREE.Vector3; r: number; d: number; slope: number } | null = null;
    for (const a of shape.branches) {
      if (a === b || a.level >= b.level) continue;
      for (let i = 0; i < a.points.length - 1; i++) {
        const d = a.points[i].distanceTo(fork);
        if (!under || d < under.d) under = { p: a.points[i], r: a.radii[i], d, slope: Math.abs(a.points[i + 1].y - a.points[i].y) / Math.max(1e-3, a.points[i].distanceTo(a.points[i + 1])) };
      }
    }
    if (!under || under.r < 0.42) continue;
    const score = fork.y - Math.abs(b.points[1].y - fork.y) * 0.4 - under.slope * 8;
    if (!best || score > best.score) best = { p: fork.clone().addScaledVector(UP, under.r * (1.2 - under.slope * 0.4)), score };
  }
  return best?.p ?? null;
}

/** The eagles' tree: the tallest by a river with a fork that will hold a nest. `at` is in the world. */
export function eagleTree(): { id: string; at: THREE.Vector3 } | null {
  let best: { id: string; at: THREE.Vector3; score: number } | null = null;
  for (const id of accountIds()) {
    const model = getAccountTree(id);
    if (!model) continue;
    const p = accountPosition(id);
    const score = model.shape.crownTop - Math.max(0, riverAt(p.x, p.z).d - 60) * 0.35;
    if (best && score <= best.score) continue;
    const crook = crookOf(model.shape);
    if (crook) best = { id, at: p.clone().add(crook), score };
  }
  return best;
}

function standOn(accountId: string, wish: PerchWish, azimuth = accountApproachAzimuth(accountId)): Stand | null {
  const model = getAccountTree(accountId);
  const stand = model && (branchPerch(model.shape, azimuth, wish) ?? (wish.limb != null ? branchPerch(model.shape, azimuth, { ...wish, limb: null }) : null));
  // A conifer's boughs are too fine to hold it: it takes the leader, as raptors do.
  if (model && !stand) return { point: new THREE.Vector3(0, model.shape.height * 0.985, 0).add(accountPosition(accountId)), yaw: azimuth, flex: 0.2 };
  stand?.point.add(accountPosition(accountId));
  return stand;
}

/** The wind's push on a point of a tree: the same sum the bark's shader does (floraWind). */
export function windAt(p: THREE.Vector3, flex: number, out: THREE.Vector3): THREE.Vector3 {
  const t = floraGlobals.uTime.value;
  const w = floraGlobals.uWind.value;
  const phase = p.x * 0.021 + p.z * 0.017;
  const gust = 0.55 + 0.45 * Math.sin(t * 0.33 + phase * 0.7) * Math.sin(t * 0.19 + 1.3);
  const sway = Math.sin(t * 1.05 + phase * 3) * 0.6 + Math.sin(t * 1.83 + phase * 5) * 0.25;
  const push = (gust * 0.9 + sway * 0.55) * flex;
  return out.set(w.x * push, -Math.abs(sway) * flex * 0.1 * Math.hypot(w.x, w.z), w.z * push);
}

/** The side a fruit is looked at from: out of the crown, turned toward the side the film has been on. */
export function fruitAzimuth(accountId: string, hang: THREE.Vector3): number {
  const approach = accountApproachAzimuth(accountId);
  const out = Math.atan2(hang.x, hang.z);
  return approach + Math.atan2(Math.sin(out - approach), Math.cos(out - approach)) * 0.65;
}

/** Where a bird stands for a perch; null for the places that are not on a tree. */
export function standFor(perch: Perch): Stand | null {
  if (perch.at === "tree") return standOn(perch.accountId, { choice: perch.spot });
  if (perch.at === "limb") {
    const index = perch.unitId ? (getAccountTree(perch.accountId)?.limbIds.indexOf(perch.unitId) ?? -1) : -1;
    return standOn(perch.accountId, { limb: index >= 0 ? index : null });
  }
  if (perch.at === "fruit") {
    const hang = perch.dealId ? getAccountTree(perch.accountId)?.fruitHang[perch.dealId] : undefined;
    if (!hang) return standOn(perch.accountId, {});
    // A branch beside the fruit, on the side the film looks from, so nothing hangs in front of either.
    const azimuth = fruitAzimuth(perch.accountId, hang);
    const near = hang.clone().add(new THREE.Vector3(Math.cos(azimuth) * 6, 3, -Math.sin(azimuth) * 6));
    return standOn(perch.accountId, { near }, azimuth);
  }
  return null;
}

/** Where it sleeps: well inside a crown near the middle of the forest, and not in the eagles' tree. */
export function roost(): Stand | null {
  const ids = accountIds();
  const id = ids.find((i) => i !== eagleTree()?.id) ?? ids[0];
  return id ? standOn(id, { hidden: true }) : null;
}

/** Beside a tree, out in the air at the height of its crown: for a guide that does not perch. */
export function besideTree(accountId: string, at?: THREE.Vector3 | null): THREE.Vector3 {
  const model = getAccountTree(accountId);
  const azimuth = accountApproachAzimuth(accountId) + 0.5;
  const side = new THREE.Vector3(Math.sin(azimuth), 0, Math.cos(azimuth));
  const base = accountPosition(accountId);
  if (!model) return base.add(new THREE.Vector3(0, 110, 0)).addScaledVector(side, 60);
  if (at) return at.clone().addScaledVector(side, 9).add(new THREE.Vector3(0, 3, 0));
  const { crownCenter: c, crownRadii: r } = model.shape;
  return base.add(c).addScaledVector(side, Math.max(r.x, r.z) * 0.92).add(new THREE.Vector3(0, r.y * 0.45, 0));
}

/** The circle it soars on: centre (at flying height) and radius. */
export function soarCircle(accountId: string | null): { center: THREE.Vector3; radius: number } {
  if (!accountId) return { center: new THREE.Vector3(WORLD_CENTER.x + 20, 215, WORLD_CENTER.z + 120), radius: 190 };
  const model = getAccountTree(accountId);
  const base = accountPosition(accountId);
  const top = model?.shape.crownTop ?? 130;
  const r = model ? Math.max(model.shape.crownRadii.x, model.shape.crownRadii.z) : 50;
  return { center: base.add(new THREE.Vector3(0, top * 0.96, 0)), radius: r * 1.5 };
}
