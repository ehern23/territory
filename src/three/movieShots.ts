import * as THREE from "three";
import type { MovieFrame, MovieShot } from "@/components/demo/script";
import { WORLD_CENTER, accountApproachAzimuth, accountIds, accountPosition } from "./layout";
import { getAccountTree } from "./flora/accountTrees";
import {useBiomeStore} from "@/store/useBiomeStore";
import {tidal} from "./biomes/level";
import { guideFor, HABITS } from "./falcon/body";
import { besideTree, fruitAzimuth, standFor } from "./falcon/perches";
import { lairSite, lookout as lookoutPlace } from "./falcon/lair";
import { useWildlifeStore } from "@/store/useWildlifeStore";
import { isPortrait, portraitOverview } from "./overviewFrame";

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

/** Distance at which a box of this size fills the frame. */
function fit(width: number, height: number, aspect: number) {
  return Math.max(height / 2 / TAN, width / 2 / (TAN * aspect));
}

/** Lower the aim so the subject sits above the caption. */
export function clearCaption(pose: MoviePose, compact: boolean, amount = 1) {
  pose.target.y -= TAN * pose.distance * (compact ? 0.3 : 0.15) * amount;
  return pose;
}

/** Turn the view a little to the left of its subject, so a letter or a list has the left of the screen to itself. */
export function stepAside(pose: MoviePose, aspect: number, aside: boolean | undefined) {
  if (!aside || aspect < 1.1) return pose;
  const along = TAN * pose.distance * aspect * 0.16;
  pose.target.x -= Math.cos(pose.azimuth) * along;
  pose.target.z += Math.sin(pose.azimuth) * along;
  return pose;
}

function territory(frame: Extract<MovieFrame, { on: "territory" }>, aspect: number): MoviePose {
  if (isPortrait(aspect)) {
    const rest = portraitOverview();
    // On a narrow screen moving in would push the outer accounts out of frame, so here the film only turns.
    return { ...rest, azimuth: rest.azimuth + (frame.turn ?? 0) * 0.5 };
  }
  // The overview the app rests in, without the sideways shift it makes for
  // the territory panel (the film hides the panels).
  const pose = {
    target: new THREE.Vector3(WORLD_CENTER.x, 90, WORLD_CENTER.z - 40),
    distance: (aspect < 1.3 ? 1400 : 1290) * (frame.close ?? 1),
    polar: 1.44,
    azimuth: 0.05 + (frame.turn ?? 0),
  };
  return stepAside(pose, aspect, frame.aside);
}

function tree(frame: Extract<MovieFrame, { on: "tree" }>, aspect: number, compact: boolean): MoviePose | null {
  const model = getAccountTree(frame.accountId);
  if (!model) return null;
  const base = accountPosition(frame.accountId);
  const { crownTop, crownCenter, crownRadii } = model.shape;
  const spread = Math.max(crownRadii.x, crownRadii.z);
  const azimuth = accountApproachAzimuth(frame.accountId) + (frame.turn ?? 0);
  const close = frame.close ?? 1;

  if (frame.part === "crown") {
    const distance = fit(spread * 2.5, crownRadii.y * 2.9, aspect) * close;
    return clearCaption(
      {
        target: base
          .clone()
          .add(crownCenter)
          .setY(base.y + crownCenter.y + crownRadii.y * 0.2),
        distance,
        polar: 1.3,
        azimuth,
      },
      compact,
    );
  }

  // Headroom for the falcon, which likes the very top.
  const whole = fit(spread * 2.3, crownTop * 1.36, aspect) * 1.04;
  if (frame.part === "rise") {
    // Level with the surrounding treetops, looking across at the trunk as it
    // goes on up past them: the start of the move that shows how tall it is.
    return clearCaption(
      { target: base.clone().add(new THREE.Vector3(0, crownTop * 0.5, 0)), distance: whole * close, polar: 1.5, azimuth },
      compact,
      0.6,
    );
  }
  // A phone's letter covers the lower half and more: the tree stands above it.
  const room = compact && frame.aside ? 1.9 : 1;
  return stepAside(
    clearCaption(
      {
        target: base.clone().add(new THREE.Vector3(0, crownTop * 0.55, 0)),
        distance: whole * close * (compact && frame.aside ? 1.25 : 1),
        polar: 1.36,
        azimuth,
      },
      compact,
      room,
    ),
    aspect,
    frame.aside,
  );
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
  const azimuth = fruitAzimuth(frame.accountId, hang);
  const distance = (aspect < 0.9 ? 64 : 52) * (frame.close ?? 1);
  return clearCaption(
    {
      target: base
        .clone()
        .add(hang)
        .add(new THREE.Vector3(0, -4, 0)),
      distance,
      polar: 1.42,
      azimuth,
    },
    compact,
  );
}

function landing(frame: Extract<MovieFrame, { on: "landing" }>, aspect: number, compact: boolean): MoviePose | null {
  const kind = guideFor(useBiomeStore.getState().biome,useWildlifeStore.getState().fauna);
  const stand = standFor({ at: "limb", accountId: frame.accountId, unitId: frame.unitId });
  // One that goes round the crown needs the whole of it in view.
  if (!stand || kind === "quetzal")
    return tree({ on: "tree", accountId: frame.accountId, part: "crown", turn: frame.turn, close: 1.35 * (frame.close ?? 1) }, aspect, compact);
  const target = kind === "medusa" ? besideTree(frame.accountId, stand.point) : stand.point.clone().add(new THREE.Vector3(0, 1, 0));
  const pose = {
    target,
    distance: (aspect < 0.9 ? 60 : 48) * (kind === "medusa" ? 1.3 : 1) * (frame.close ?? 1),
    polar: 1.36,
    azimuth: accountApproachAzimuth(frame.accountId) + (frame.turn ?? 0),
  };
  // From the side the perch was chosen for, where fewest leaves hang in front of it, or as near to that as keeps the fruit out of the way.
  const base = accountPosition(frame.accountId);
  const model = getAccountTree(frame.accountId);
  const fruit = Object.values(model?.fruitHang ?? {}).map((h) => h.clone().add(base));
  const sight = new THREE.Line3(target.clone(), new THREE.Vector3());
  const on = new THREE.Vector3();
  const point = new THREE.Vector3();
  let best = Infinity;
  let angle = pose.azimuth;
  // Score the real sightline, including the shift needed for a caption. The
  // perch is fixed. Only turn around it if there is foliage between us.
  for (const by of [0, 0.24, -0.24, 0.52, -0.52, 0.87, -0.87, 1.26, -1.26]) {
    const azimuth = pose.azimuth + by;
    const candidate = stepAside(
      clearCaption({ ...pose, target: target.clone(), azimuth }, compact, compact && frame.aside ? 1.9 : 1),
      aspect,
      frame.aside,
    );
    sight.end.setFromSphericalCoords(pose.distance, pose.polar, azimuth).add(candidate.target);
    let score = Math.abs(by) * 1.6;
    for (const f of fruit) if (sight.closestPointToPoint(f, true, on).distanceToSquared(f) < 36) score += 18;
    for (const card of model?.shape.cards ?? []) {
      if (score >= best) break;
      point.copy(card.center).add(base);
      const radius = card.size * 0.52 + 1.25;
      if (sight.closestPointToPoint(point, true, on).distanceToSquared(point) < radius * radius) {
        score += on.distanceToSquared(sight.end) < 100 ? 5 : 1;
      }
    }
    if (score < best) {
      best = score;
      angle = azimuth;
    }
    if (best === 0) break;
  }
  return stepAside(clearCaption({ ...pose, azimuth: angle }, compact, compact && frame.aside ? 1.9 : 1), aspect, frame.aside);
}

/**
 * In the messenger's cave on the cliff, looking out past it over the valley.
 * The viewer stands back inside; the view is turned so the animal stands
 * where the screen has room for it (right of the words on a wide screen,
 * above them on a phone).
 *
 * The aim is a point far out over the valley, so that the same framing with
 * the camera `outside` that many metres nearer it is the same line of sight
 * from out in the open air: a move between the two glides straight in
 * through the mouth, backwards, and never through the mountain.
 */
const LOOK_AHEAD = 320;
function lookout(frame: Extract<MovieFrame, { on: "lookout" }>, aspect: number, top?: number): MoviePose {
  const kind = guideFor(useBiomeStore.getState().biome,useWildlifeStore.getState().fauna);
  const place = lookoutPlace(kind, HABITS[kind].wild);
  const { mouth, yaw } = tidal(useBiomeStore.getState().biome)?{mouth:place.subject,yaw:Math.PI}:lairSite();
  let swing = frame.turn ?? 0;
  if (frame.toward && accountIds().includes(frame.toward)) {
    const p = accountPosition(frame.toward);
    const want = Math.atan2(p.x - mouth.x, p.z - mouth.z);
    swing += THREE.MathUtils.clamp(Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)), -0.35, 0.35) * 0.25;
  }
  // The tallest feature in the folded pose is the crown. Reserve space
  // above the measured headline for the crown, feet and contact shadow.
  // On a narrow screen keep the head away from the two upper controls.
  const portrait = aspect < 0.9 || top !== undefined;
  const headroom = Math.max(0.16, Math.min(0.38, top ?? 0.31));
  const height = kind === "falcon" ? 1.63 : kind === "quetzal" ? 14 : 8.8;
  // Never put the camera behind the back wall of the cave.
  const room = portrait
    ? THREE.MathUtils.clamp(
        height / (2 * TAN * place.eye.distanceTo(place.subject) * (headroom - 0.066)),
        1,
        kind === "quetzal" ? 1.29 : kind === "medusa" ? 1.65 : 2.2,
      )
    : 1;
  const back = place.eye
    .clone()
    .sub(place.subject)
    .multiplyScalar(room / (frame.close ?? 1));
  back.applyAxisAngle(new THREE.Vector3(0, 1, 0), swing);
  const eye = place.subject.clone().add(back);
  // A Quetzalcoatlus, seen from deep in the cave, keeps clear of the arch.
  const inset = kind === "falcon" ? Math.max(0.018, (headroom - 0.19) * 0.34) : 0.018;
  const [sx, sy] = portrait
    ? [0.06, Math.min(kind === "falcon" ? 0.81 : 0.48, 1 - headroom - inset)]
    : [kind === "quetzal" ? 0.34 : aspect < 1.27 ? 0.59 : 0.46, -0.04];
  const d = place.subject.clone().sub(eye);
  // Turn the view so the animal falls at (sx, sy) on the screen.
  const heading = Math.atan2(d.x, d.z) + Math.atan(sx * TAN * aspect);
  const pitch = Math.asin(d.y / d.length()) - Math.atan(sy * TAN);
  const fwd = new THREE.Vector3(Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), Math.cos(heading) * Math.cos(pitch));
  const target = eye.clone().addScaledVector(fwd, LOOK_AHEAD);
  return { target, distance: LOOK_AHEAD - (frame.outside ?? 0), polar: Math.PI / 2 + pitch, azimuth: heading + Math.PI };
}

export function moviePose(frame: MovieFrame, aspect: number, compact: boolean, top?: number): MoviePose | null {
  switch (frame.on) {
    case "territory":
      return territory(frame, aspect);
    case "tree":
      return tree(frame, aspect, compact);
    case "limb":
      return limb(frame, aspect, compact);
    case "fruit":
      return fruit(frame, aspect, compact);
    case "landing":
      return landing(frame, aspect, compact);
    case "lookout":
      return lookout(frame, aspect, top);
  }
}

/** The framings that can be taken from another side. */
type Swings = Extract<MovieFrame, { on: "tree" | "limb" | "landing" }>;
const swings = (frame: MovieFrame): frame is Swings => frame.on === "tree" || frame.on === "limb" || frame.on === "landing";
const turned = (frame: MovieFrame, by: number): MovieFrame => (by === 0 || !swings(frame) ? frame : { ...frame, turn: (frame.turn ?? 0) + by });

/**
 * How far to swing a tree's framings round so that no neighbouring giant
 * stands in front of it: the smallest turn with a clear view in all of them.
 */
function clearSwing(frames: MovieFrame[], aspect: number, compact: boolean): number {
  const subject = frames[0];
  if (!swings(subject)) return 0;
  const others = accountIds()
    .filter((id) => id !== subject.accountId)
    .map((id) => {
      const p = accountPosition(id);
      const m = getAccountTree(id);
      return { x: p.x, z: p.z, r: m ? Math.max(m.shape.crownRadii.x, m.shape.crownRadii.z) + 8 : 60, top: p.y + (m?.shape.crownTop ?? 130) + 6 };
    });
  const eye = new THREE.Vector3();
  const at = new THREE.Vector3();
  const blocked = (frame: MovieFrame) => {
    const pose = moviePose(frame, aspect, compact);
    if (!pose) return false;
    eye.setFromSphericalCoords(pose.distance, pose.polar, pose.azimuth).add(pose.target);
    for (let k = 0; k <= 0.86; k += 0.04) {
      at.copy(eye).lerp(pose.target, k);
      // A crown close to the lens fills a corner of the frame even when it is clear of the middle.
      const berth = 22 * (1 - k);
      if (others.some((o) => at.y < o.top + berth && Math.hypot(at.x - o.x, at.z - o.z) < o.r + berth)) return true;
    }
    return false;
  };
  for (let step = 0; step <= 9; step++) {
    for (const swing of step ? [step * 0.14, -step * 0.14] : [0]) {
      if (!frames.some((f) => blocked(turned(f, swing)))) return swing;
    }
  }
  return 0;
}

/** Both ends of a scene's move, or null while the trees are still growing. */
export function resolveMovieShot(shot: MovieShot, aspect: number, compact: boolean, top?: number): { from: MoviePose; to: MoviePose } | null {
  // A move on one subject swings as a whole; a move from the tree to a branch frames each end for itself.
  const together = shot.from.on === shot.to.on;
  const swingFrom = clearSwing(together ? [shot.from, shot.to] : [shot.from], aspect, compact);
  const swingTo = together ? swingFrom : clearSwing([shot.to], aspect, compact);
  const from = moviePose(turned(shot.from, swingFrom), aspect, compact, top);
  const to = moviePose(turned(shot.to, swingTo), aspect, compact, top);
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
