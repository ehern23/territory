import * as THREE from "three";
import { createRng } from "@/lib/random";
import type { Branch, TreeShape } from "./generateTree";

/**
 * Geometry from a TreeShape: one merged bark mesh and one merged foliage mesh.
 *
 * Bark vertices carry `aBark = (flex, limb)` for wind and per-limb state.
 * Foliage vertices carry the card centre, `aLeaf = (colourRand, densityRand,
 * limb, flex)` and a baked crown-occlusion term, so thinning, colour and wind
 * all happen in the shader without rebuilding geometry.
 */

const RADIAL = [56, 18, 8, 5];
const RADIAL_LOW = [12, 5, 3];
/** Metres of trunk one bark tile covers: coarser on the giants, whose fissures are old and deep. */
const barkTile = (trunkRadius: number) => (trunkRadius > 3.5 ? 5.2 : 2.8);

interface Root {
  angle: number;
  reach: number;
  bend: number;
  rise: number;
}

export interface TreeGeometries {
  bark: THREE.BufferGeometry;
  foliage: THREE.BufferGeometry;
}

function frames(points: THREE.Vector3[]) {
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    tangents.push(b.clone().sub(a).normalize());
  }
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];
  // Parallel transport from an arbitrary initial normal.
  const t0 = tangents[0];
  let n = new THREE.Vector3(0, 0, 1);
  if (Math.abs(t0.dot(n)) > 0.9) n = new THREE.Vector3(1, 0, 0);
  n = n.sub(t0.clone().multiplyScalar(n.dot(t0))).normalize();
  for (let i = 0; i < points.length; i++) {
    if (i > 0) {
      const axis = new THREE.Vector3().crossVectors(tangents[i - 1], tangents[i]);
      const len = axis.length();
      if (len > 1e-6) {
        axis.divideScalar(len);
        const angle = Math.acos(THREE.MathUtils.clamp(tangents[i - 1].dot(tangents[i]), -1, 1));
        n = n.clone().applyAxisAngle(axis, angle);
      }
    }
    normals.push(n.clone());
    binormals.push(new THREE.Vector3().crossVectors(tangents[i], n).normalize());
  }
  return { tangents, normals, binormals };
}

/** More rings where the outline changes quickly. */
function subdivide(b: Branch, parts: (y: number) => number) {
  const curve = new THREE.CatmullRomCurve3(b.points);
  const points: THREE.Vector3[] = [];
  const radii: number[] = [];
  const flex: number[] = [];
  const last = b.points.length - 1;
  for (let i = 0; i < last; i++) {
    const n = parts(b.points[i].y);
    for (let k = 0; k < n; k++) {
      const f = k / n;
      points.push(k ? curve.getPoint((i + f) / last) : b.points[i].clone());
      radii.push(THREE.MathUtils.lerp(b.radii[i], b.radii[i + 1], f));
      flex.push(THREE.MathUtils.lerp(b.flex[i], b.flex[i + 1], f));
    }
  }
  points.push(b.points[last].clone());
  radii.push(b.radii[last]);
  flex.push(b.flex[last]);
  return { points, radii, flex };
}

/** Normals from the surface as built, so light follows every lobe, buttress and taper. */
function shadeRings(pos: number[], nor: number[], base: number, rings: number, radial: number) {
  const ring = radial + 1;
  const at = (i: number, j: number, out: THREE.Vector3) => out.fromArray(pos, (base + i * ring + ((j + radial) % radial)) * 3);
  const [a, b, c, d, n, out] = Array.from({ length: 6 }, () => new THREE.Vector3());
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j <= radial; j++) {
      at(i, j + 1, a).sub(at(i, j - 1, b));
      at(Math.min(rings - 1, i + 1), j, c).sub(at(Math.max(0, i - 1), j, d));
      n.crossVectors(c, a);
      const o = (base + i * ring + j) * 3;
      out.fromArray(nor, o);
      if (n.lengthSq() < 1e-14) continue;
      n.normalize();
      if (n.dot(out) < 0) n.negate();
      n.toArray(nor, o);
    }
  }
}

export function buildBarkGeometry(shape: TreeShape, opts: { lowDetail?: boolean } = {}) {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const bark: number[] = [];
  const idx: number[] = [];
  const rng = createRng(7);
  const flareH = shape.height * 0.1;
  const tile = barkTile(shape.trunkRadius);

  // Surface roots, and the buttresses the trunk swells into above each one.
  const r0 = shape.trunkRadius;
  const roots: Root[] = [];
  if (!opts.lowDetail && r0 >= 3.5) {
    const dice = createRng(Math.round(shape.height * 1049));
    for (let i = 0; i < 9; i++) {
      roots.push({ angle: i * 2.399963 + dice.range(-0.16, 0.16), reach: dice.range(2.75, 4.1), bend: dice.range(-0.32, 0.32), rise: dice.range(1.5, 2.25) });
    }
  }
  const buttress = (theta: number, phase: number) => {
    if (!roots.length) return Math.pow(0.5 + 0.5 * Math.cos(theta * 5 + phase), 2.2) * 0.55;
    let sum = 0;
    for (const root of roots) {
      const d = Math.atan2(Math.sin(theta - root.angle), Math.cos(theta - root.angle));
      sum = Math.max(sum, Math.exp(-(d * d) / 0.05));
    }
    return sum;
  };

  const addBranch = (b: Branch) => {
    let radial = RADIAL[Math.min(RADIAL.length - 1, b.level)];
    // Distant trees: fewer sides and every other ring — bark is mostly hidden by foliage.
    let points = b.points;
    let radii = b.radii;
    let flex = b.flex;
    if (opts.lowDetail) {
      radial = RADIAL_LOW[Math.min(RADIAL_LOW.length - 1, b.level)];
      if (b.level >= 1) {
        const keep = b.points.map((_, i) => i % 2 === 0 || i === b.points.length - 1);
        points = b.points.filter((_, i) => keep[i]);
        radii = b.radii.filter((_, i) => keep[i]);
        flex = b.flex.filter((_, i) => keep[i]);
      }
    } else if (b.level === 0) {
      ({ points, radii, flex } = subdivide(b, (y) => (y < flareH * 1.3 ? 9 : 3)));
    }
    const { normals, binormals } = frames(points);
    const base = pos.length / 3;
    const uRepeat = Math.max(1, Math.round((Math.PI * 2 * radii[0]) / tile));
    const phase = rng.range(0, Math.PI * 2);
    let v = 0;
    for (let i = 0; i < points.length; i++) {
      if (i > 0) v += points[i].distanceTo(points[i - 1]) / tile;
      const p = points[i];
      const r = radii[i];
      for (let j = 0; j <= radial; j++) {
        const theta = ((j % radial) / radial) * Math.PI * 2;
        const dir = normals[i]
          .clone()
          .multiplyScalar(Math.cos(theta))
          .addScaledVector(binormals[i], Math.sin(theta));
        let rr = r;
        if (b.level === 0 && p.y < flareH) {
          // Root flare: the whole base widens, and each root lifts a buttress up the bole.
          const k = 1 - THREE.MathUtils.smoothstep(p.y, -0.6, flareH);
          rr = r * (1 + 0.3 * k * k + 0.72 * Math.pow(k, 2.4) * buttress(Math.atan2(dir.z, dir.x), phase));
        }
        // Old wood is never round: broad, shallow lobes that wander up the
        // stem. Only as many as the ring has vertices to describe.
        if (b.level <= 1 && !opts.lowDetail) {
          rr *= 1 + 0.03 * Math.cos(theta * 5 + phase + v * 0.42) + 0.034 * Math.sin(theta * 3 - v * 0.5) + (b.level === 0 ? 0.012 * Math.cos(theta * 11 + phase * 2 + v * 1.3) : 0);
        }
        // The foot goes on down past the soil line, so no gap shows between the roots.
        const footing = b.level === 0 && i === 0 ? r0 * 0.4 : 0;
        pos.push(p.x + dir.x * rr, p.y + dir.y * rr - footing, p.z + dir.z * rr);
        nor.push(dir.x, dir.y, dir.z);
        uv.push((j / radial) * uRepeat, v);
        bark.push(flex[i], b.limb);
      }
    }
    const ring = radial + 1;
    shadeRings(pos, nor, base, points.length, radial);
    for (let i = 0; i < points.length - 1; i++) {
      for (let j = 0; j < radial; j++) {
        const a = base + i * ring + j;
        const c = base + (i + 1) * ring + j;
        // Counter-clockwise from outside. The other way round, the near side is culled and you look in at the far wall.
        idx.push(a, a + 1, c, c, a + 1, c + 1);
      }
    }
  };

  for (const b of shape.branches) {
    if (opts.lowDetail && b.level >= 3) continue;
    addBranch(b);
  }

  // Carry the trunk into the soil. Merge these into the existing bark draw,
  // with no wind, fruit slots or business-unit IDs attached to the roots.
  for (const { angle, reach, bend, rise } of roots) {
    const foot = (d: number, y: number, b: number) => new THREE.Vector3(Math.cos(angle + b) * d, y, Math.sin(angle + b) * d).multiplyScalar(r0);
    // It starts inside the bole and surfaces along the buttress, so there is no seam where root meets trunk.
    const points = new THREE.CatmullRomCurve3([
      foot(0.45, 0.42 + rise * 0.05, 0), foot(1.0, 0.36, 0),
      foot(1.65, 0.16, bend * 0.2), foot(reach * 0.74, 0.02, bend),
      foot(reach * 0.9, -0.09, bend * 0.8), foot(reach, -0.46, bend * 1.3),
    ]).getSpacedPoints(16);
    const girth = [0.1, 0.34, 0.33, 0.22, 0.13, 0.03];
    const radii = points.map((_, i) => {
      const f = (i / 16) * 5;
      const k = Math.min(4, Math.floor(f));
      return THREE.MathUtils.lerp(girth[k], girth[k + 1], f - k) * r0;
    });
    addBranch({ points, radii, flex: points.map(() => 0), level: 1, limb: -1 });
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("aBark", new THREE.Float32BufferAttribute(bark, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

export function buildFoliageGeometry(shape: TreeShape, opts: { cardScale?: number; keep?: number } = {}) {
  const rng = createRng(11);
  const cardScale = opts.cardScale ?? 1;
  const keep = opts.keep ?? 1;
  const cards = keep < 1 ? shape.cards.filter(() => rng.next() < keep) : shape.cards;
  const n = cards.length;
  const pos = new Float32Array(n * 12);
  const nor = new Float32Array(n * 12);
  const uv = new Float32Array(n * 8);
  const center = new Float32Array(n * 12);
  const leaf = new Float32Array(n * 16);
  const shade = new Float32Array(n * 4);
  const idx: number[] = [];
  const c0 = shape.crownCenter;
  const r = shape.crownRadii;
  const r2 = new THREE.Vector3(r.x * r.x, r.y * r.y, r.z * r.z);
  const corner = new THREE.Vector3();
  const ell = new THREE.Vector3();
  const lump = new THREE.Vector3();

  // A crown is not one dome but a few masses of leaves, one to each limb, with
  // dark gaps between them. Each mass gets its own centre and extent to shade by.
  const masses = new Map<number, { centre: THREE.Vector3; spread: number; n: number }>();
  for (const c of cards) {
    const m = masses.get(c.limb) ?? { centre: new THREE.Vector3(), spread: 0, n: 0 };
    m.centre.add(c.center);
    m.n++;
    masses.set(c.limb, m);
  }
  for (const m of masses.values()) m.centre.divideScalar(m.n);
  for (const c of cards) masses.get(c.limb)!.spread += c.center.distanceToSquared(masses.get(c.limb)!.centre);
  for (const m of masses.values()) m.spread = Math.sqrt(m.spread / m.n) * 1.5 + 1e-3;
  const massed = masses.size > 1;

  cards.forEach((card, k) => {
    const nrm = card.normal;
    const t = new THREE.Vector3().crossVectors(nrm, Math.abs(nrm.y) < 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    t.applyAxisAngle(nrm, rng.range(0, Math.PI * 2));
    if (card.along) t.copy(card.along).addScaledVector(nrm, -card.along.dot(nrm)).normalize();
    const b = new THREE.Vector3().crossVectors(nrm, t).normalize();
    const h = (card.size * cardScale) / 2;
    const cell = rng.int(0, 3);
    const u0 = (cell % 2) * 0.5 + 0.004;
    const v0 = Math.floor(cell / 2) * 0.5 + 0.004;
    const span = 0.492;
    const rColor = rng.next();
    const rDensity = rng.next();

    const rel = card.center.clone().sub(c0).divide(r);
    const depth = rel.length();
    const y01 = THREE.MathUtils.clamp(rel.y * 0.5 + 0.5, 0, 1);
    const mass = masses.get(card.limb)!;
    lump.copy(card.center).sub(mass.centre).divideScalar(mass.spread);
    // The hollow of each mass, and its underside, sit in the shade of the rest.
    const cleft = massed ? THREE.MathUtils.lerp(0.72, 1.04, THREE.MathUtils.smoothstep(lump.length() + lump.y * 0.55, 0.1, 1.15)) : 1;
    const occl =
      cleft *
      THREE.MathUtils.lerp(0.5, 1, THREE.MathUtils.smoothstep(depth, 0.2, 1.0)) *
      THREE.MathUtils.lerp(0.68, 1.06, y01);

    const sx = [-1, 1, 1, -1];
    const sy = [-1, -1, 1, 1];
    for (let q = 0; q < 4; q++) {
      corner.copy(card.center).addScaledVector(t, sx[q] * h).addScaledVector(b, sy[q] * h);
      const o = (k * 4 + q) * 3;
      pos[o] = corner.x;
      pos[o + 1] = corner.y;
      pos[o + 2] = corner.z;
      // Ellipsoid normal blended with the card normal: the crown shades as a volume.
      ell.copy(corner).sub(c0).divide(r2).normalize();
      if (massed) ell.multiplyScalar(0.42).addScaledVector(lump.copy(corner).sub(mass.centre).normalize(), 0.44).addScaledVector(nrm, 0.3).normalize();
      else ell.multiplyScalar(0.72).addScaledVector(nrm, 0.36).normalize();
      nor[o] = ell.x;
      nor[o + 1] = ell.y;
      nor[o + 2] = ell.z;
      center[o] = card.center.x;
      center[o + 1] = card.center.y;
      center[o + 2] = card.center.z;
      const u = (k * 4 + q) * 2;
      uv[u] = u0 + (sx[q] * 0.5 + 0.5) * span;
      uv[u + 1] = v0 + (sy[q] * 0.5 + 0.5) * span;
      const l = (k * 4 + q) * 4;
      leaf[l] = rColor;
      leaf[l + 1] = rDensity;
      leaf[l + 2] = card.limb;
      leaf[l + 3] = card.flex;
      shade[k * 4 + q] = occl;
    }
    const a = k * 4;
    idx.push(a, a + 1, a + 2, a, a + 2, a + 3);
  });

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("aCenter", new THREE.BufferAttribute(center, 3));
  g.setAttribute("aLeaf", new THREE.BufferAttribute(leaf, 4));
  g.setAttribute("aShade", new THREE.BufferAttribute(shade, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

export function buildTreeGeometries(shape: TreeShape, opts: { lowDetail?: boolean; cardScale?: number; keep?: number } = {}): TreeGeometries {
  return {
    bark: buildBarkGeometry(shape, opts),
    foliage: buildFoliageGeometry(shape, opts),
  };
}
