import * as THREE from "three";
import { createRng } from "@/lib/random";
import type { Branch, LeafCard, TreeShape } from "./generateTree";

/**
 * Procedural spruce / fir / redwood. A straight leader carries limbs that
 * spiral up it, uneven in length, some missing, so the outline is ragged and
 * sky shows through. Needle sprays are cards that lie along their limb and
 * point the way it grows.
 * Output matches TreeShape so the same mesh builder and shaders apply.
 */

export interface ConiferParams {
  seed: number;
  height: number;
  trunkRadius: number;
  /** Crown width relative to height. */
  width?: number;
  cardSize?: number;
  density?: number;
  /** Fraction of the trunk below the lowest whorl (redwoods hold their crown high). */
  firstWhorl?: number;
  /** Buttress flare at the base, as a multiple of the trunk radius. */
  flare?: number;
}

export function generateConifer(p: ConiferParams): TreeShape {
  const rng = createRng(p.seed);
  const H = p.height;
  const R = p.trunkRadius;
  const width = p.width ?? 0.28;
  const card = p.cardSize ?? H * 0.09;
  const density = p.density ?? 1;
  const flare = p.flare ?? 0;
  const branches: Branch[] = [];
  const cards: LeafCard[] = [];

  // Trunk: straight with a slight sway.
  const tp: THREE.Vector3[] = [];
  const tr: number[] = [];
  const tf: number[] = [];
  const steps = 12;
  const lean = new THREE.Vector2(rng.gauss() * 0.02, rng.gauss() * 0.02);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    tp.push(new THREE.Vector3(lean.x * t * H, -0.8 + t * H, lean.y * t * H));
    tr.push(Math.max(0.06, R * (1 - t) ** 1.1 * (1 + flare * Math.exp(-t * 28))));
    tf.push(0.02 + 0.25 * t * t);
  }
  branches.push({ points: tp, radii: tr, flex: tf, level: 0, limb: -1 });

  const firstWhorl = p.firstWhorl ?? 0.16;
  // One side of a wild conifer always does better than the other, and storms take limbs.
  const favoured = rng.range(0, Math.PI * 2);
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const spray = (center: THREE.Vector3, along: THREE.Vector3, size: number, roll: number, flex: number) => {
    // Flat to the sky, tipped a little about its own twig so no two lie in one plane.
    side.crossVectors(along, up).normalize();
    const normal = new THREE.Vector3().crossVectors(side, along).normalize().applyAxisAngle(along, roll);
    if (normal.y < 0) normal.negate();
    cards.push({ center, normal, size, limb: -1, flex, along: along.clone() });
  };
  const limbsUp = Math.round((H / 0.44) * (0.7 + 0.3 * density));
  let turn = rng.range(0, Math.PI * 2);
  for (let w = 0; w < limbsUp; w++) {
    const t = firstWhorl + (0.985 - firstWhorl) * ((w + rng.range(-0.4, 0.4)) / (limbsUp - 1));
    if (t < firstWhorl || t > 0.99) continue;
    // Bare, broken stretches low in the crown let the light through.
    const low = 1 - (t - firstWhorl) / (1 - firstWhorl);
    if (rng.next() < 0.1 + 0.26 * low ** 3) continue;
    turn += 2.399 + rng.gauss() * 0.35;
    const lit = 1 + 0.22 * Math.cos(turn - favoured);
    const reach = (H * width * Math.pow(1 - t, 0.78) * lit * (rng.chance(0.14) ? rng.range(1.15, 1.42) : rng.range(0.55, 1.08)) + 0.35) * (t > 0.9 ? 0.85 : 1);
    const y = -0.8 + t * H;
    const centre = new THREE.Vector3(lean.x * t * H, y, lean.y * t * H);
    const dir = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn));
    const pts: THREE.Vector3[] = [];
    const radii: number[] = [];
    const flex: number[] = [];
    const segs = 4;
    // Young shoots reach up, old limbs hang and lift again at the tip.
    const rise = THREE.MathUtils.lerp(-0.12, 0.62, t ** 2.2) + rng.gauss() * 0.07;
    const sag = 0.42 * low + 0.1;
    for (let s = 0; s <= segs; s++) {
      const f = s / segs;
      pts.push(centre.clone().addScaledVector(dir, reach * f).add(new THREE.Vector3(0, reach * (rise * f - sag * f * f + 0.16 * low * f ** 4), 0)));
      // Big trunks still carry slender limbs.
      radii.push(Math.max(0.025, Math.min(R * 0.3, 0.34) * (1 - t) * (1 - f) + 0.025));
      flex.push(0.05 + 0.4 * f * (reach / H));
    }
    branches.push({ points: pts, radii, flex, level: 2, limb: -1 });
    // Overlapping sprays out along the limb, each pointing the way it grows, with shoots swept off to either side.
    const size = Math.min(card, Math.max(card * 0.5, reach * 0.72));
    const m = Math.max(1, Math.round(reach / (size * 0.46)));
    const at = (f: number) => {
      const i = Math.min(segs - 1, Math.floor(f * segs));
      return pts[i].clone().lerp(pts[i + 1], f * segs - i);
    };
    for (let c = 0; c < m; c++) {
      const f = THREE.MathUtils.lerp(m > 1 ? 0.24 : 0.5, 0.94, m > 1 ? c / (m - 1) : 1);
      const along = at(Math.min(1, f + 0.08)).sub(at(Math.max(0, f - 0.08))).normalize();
      const bend = 0.1 + 0.4 * f * (reach / H);
      const s = size * rng.range(0.82, 1.18) * (1 - 0.22 * f);
      spray(at(f), along, s, rng.gauss() * 0.34, bend);
      // Twigs hang from the limb as well as fanning out from it: seen from the side, a flat fan is only a line.
      if (c % 2 === 0) {
        const hang = along.clone().add(new THREE.Vector3(0, -0.55 - 0.5 * low, 0)).normalize();
        spray(at(f).addScaledVector(hang, s * 0.22), hang, s * 0.85, (rng.chance(0.5) ? 1 : -1) * rng.range(0.8, 1.35), bend);
      }
      if (reach > card * 0.8 && c < m - 1) {
        const off = (c % 2 ? 1 : -1) * rng.range(0.6, 1.0);
        const swept = along.clone().applyAxisAngle(up, off).add(new THREE.Vector3(0, -0.16 - 0.2 * low, 0)).normalize();
        spray(at(f).addScaledVector(swept, s * 0.42), swept, s * rng.range(0.7, 0.95), rng.gauss() * 0.4, bend);
      }
    }
  }
  // The leader: a thin spire, not a tuft.
  for (let c = 0; c < 5; c++) {
    const a = c * 2.4;
    const along = new THREE.Vector3(Math.cos(a) * 0.32, 1, Math.sin(a) * 0.32).normalize();
    const normal = new THREE.Vector3(Math.cos(a + 1.57), 0.1, Math.sin(a + 1.57)).normalize();
    cards.push({ center: new THREE.Vector3(lean.x * H, H - 0.9 - c * card * 0.17, lean.y * H), normal, size: card * (0.34 + 0.06 * c), limb: -1, flex: 0.3, along });
  }

  const box = new THREE.Box3();
  for (const c of cards) box.expandByPoint(c.center);
  const crownCenter = box.getCenter(new THREE.Vector3());
  const crownRadii = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).addScalar(card * 0.4);
  return {
    height: H,
    crownTop: H,
    crownCenter,
    crownRadii,
    trunkRadius: R,
    branches,
    cards,
    limbs: [],
    fruitSlots: [],
    perches: [],
  };
}
