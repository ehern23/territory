import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createRng } from "@/lib/random";
import { accountClearings } from "../layout";
import { shelf } from "./level";

export function garden(kelp: boolean) {
  const r = createRng(8121),
    clear = accountClearings(),
    plants = [];
  for (let i = 0; i < (kelp ? 5000 : 3300); i++) {
    const x = r.range(-1460, 1460),
      z = r.range(-1600, 1260);
    const channel =
      Math.sin(0.009 * x + 0.004 * z + 1.4 * Math.cos(0.011 * z)) + 0.46 * Math.cos(0.015 * z - 0.007 * x);
    if (channel < r.range(-0.75, 0.18) || clear.some((p) => Math.hypot(p.x - x, p.z - z) < 77)) continue;
    plants.push({ x, z, y: kelp ? shelf(x, z) : 0, h: r.range(0.48, 1.38) * (kelp ? 66 : 33), yaw: r.next() * 6.28 });
  }
  return plants;
}

// Arched prop roots taper into the tide. Use the same local units for stands and landmarks.
// Far stands take fewer sides and steps along the same curves.
export function stilts(seed: number, sides = 8, steps = 9) {
  const rng = createRng(seed),
    p: number[] = [],
    idx: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4 + rng.range(-0.29, 0.29),
      b = rng.range(-0.55, 0.55),
      h = rng.range(6, 13),
      d = rng.range(5, 12);
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        u = d * Math.sin(t * 1.51),
        r = 0.6 - 0.36 * t;
      const x = u * Math.cos(a + b * t + 0.09 * Math.sin(t * 7 + i)),
        z = u * Math.sin(a + b * t + 0.09 * Math.sin(t * 7 + i)),
        y = h * (1 - t * t) - 1.4 * t + Math.sin(t * 7) * 0.4;
      // The seam is doubled so bark wraps without a smear.
      for (let k = 0; k <= sides; k++) {
        const f = (k * Math.PI * 2) / sides,
          v = p.length / 3;
        p.push(x + r * Math.cos(f), y + r * Math.sin(f - a) * (0.8 - t), z + r * Math.sin(f));
        uv.push(k / sides, t * (h + d) * 0.14);
        if (j && k) idx.push(v - sides - 2, v - sides - 1, v, v, v - 1, v - sides - 2);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Account trees are large enough to walk under. Follow each prop root with a
// tapering ring and let smaller braces split off toward the mud.
/** Where the bole's axis stands at a height, and how thick it is there. */
export type Bole = (y: number) => { x: number; z: number; r: number };

export function propRoots(seed: number, bole: Bole = () => ({ x: 0, z: 0, r: 1.5 })) {
  const rng = createRng(seed),
    parts: T.BufferGeometry[] = [];
  function limb(points: T.Vector3[], radius: number, steps: number, collar = 1) {
    const path = new T.CatmullRomCurve3(points);
    const tube = new T.TubeGeometry(path, steps, radius, 12, false);
    const { position: p, uv } = tube.attributes;
    const center = new T.Vector3(),
      v = new T.Vector3();
    const length = path.getLength();
    for (let i = 0; i < p.count; i++) {
      const t = uv.getX(i),
        angle = uv.getY(i);
      path.getPointAt(t, center);
      v.fromBufferAttribute(p, i)
        .sub(center)
        .multiplyScalar((1 - 0.67 * t) * T.MathUtils.lerp(collar, 1, T.MathUtils.smoothstep(t, 0.02, 0.2)) * (0.98 + 0.08 * Math.cos(t * 11 + angle * Math.PI * 6)))
        .add(center);
      p.setXYZ(i, v.x, v.y, v.z);
      uv.setXY(i, angle, t * length * 0.27);
    }
    tube.computeVertexNormals();
    parts.push(tube);
  }
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4 + rng.range(-0.37, 0.37),
      h = rng.range(5, 13),
      // Wide enough that a root leaves the bole cleanly instead of breaking its surface twice.
      d = rng.range(7, 12.5);
    // Every root springs from the wood itself and carries on the way it was
    // heading: old trunks lean, and roots set round one fixed axis would hang
    // in the air on one side and double back through the bole on the other.
    const { x, z, r } = bole(h);
    const at = (reach: number, y: number, turn: number, lean: number) =>
      new T.Vector3(x * lean + reach * Math.cos(a + turn), y, z * lean + reach * Math.sin(a + turn));
    const thick = rng.range(0.41, 0.82);
    const elbow = at(0.58 * d, h * 0.68, rng.range(-0.26, 0.26), 0.7);
    limb(
      [
        at(0.35 * r, h, 0, 1),
        at(Math.max(0.3 * d, 1.5 * r), h * 0.9, 0.06, 1),
        elbow,
        at(0.83 * d, h * 0.36, rng.range(-0.23, 0.23), 0.35),
        at(d, -1.8, rng.range(-0.31, 0.31), 0.2),
      ],
      thick,
      28,
      // No thicker, where it begins, than fits inside the wood, whose lobes run well in from its radius.
      Math.min(1, (0.6 * r) / thick),
    );
    if (i % 3 !== 1)
      limb([elbow, at(0.63 * d, 0.46 * h, 0.21, 0.6), at(0.69 * d, 0.22 * h, 0.39, 0.5), at(0.78 * d, -1.4, 0.54, 0.4)], 0.31, 14, 0.2);
  }
  const roots = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return roots;
}

/**
 * Giant kelp, one unit tall. Each stipe climbs toward the light and carries a
 * blade at every node: a gas bulb holds its base up, and the rest of the long
 * ribbon trails off on the current. uv.x runs across a blade (0.5 on its
 * midrib), uv.y along it; negative uv.y marks stipes and bulbs. Fewer segments
 * and no bulbs give the same plant, more simply, for far away.
 */
export function fronds(seed: number, n: number, steps: number, segments = 4, bulbs = true) {
  const rng = createRng(seed),
    p: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    colors: number[] = [];
  const pos = new T.Vector3(),
    q = new T.Vector3(),
    last = new T.Vector3(),
    along = new T.Vector3(),
    across = new T.Vector3(),
    out = new T.Vector3();
  const current = new T.Vector3(0.86, 0, 0.5);
  function point(v: T.Vector3, u: number, t: number, intensity: number) {
    p.push(v.x, v.y, v.z);
    uv.push(u, t);
    colors.push(intensity, intensity * 1.05, intensity * 0.24);
  }
  const bare = Math.ceil(0.12 * steps);
  // A plant with few stipes has room for fuller blades.
  const full = n < 8 ? 1.55 : 1;
  // Coarser blades cut their own corners: widen them to cover as much water.
  const cut = segments < 4 ? 1.1 : 1;
  for (let i = 0; i < n; i++) {
    const phi = i * 2.4,
      h = i === 0 ? 1 : rng.range(0.6, 1),
      width = rng.range(0.03, 0.115) * Math.min(1, 0.55 + n / 40),
      tint = rng.range(0.62, 1);
    let prev = -1;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        a = phi + t * 4;
      pos.set(
        t * width * Math.cos(phi) + 0.023 * Math.sin(a * 2) * t + 0.05 * t * t,
        h * t,
        t * width * Math.sin(phi) + 0.035 * Math.sin(a) * t,
      );
      const stem = p.length / 3;
      const w = 0.0034 * (1 - 0.5 * t);
      for (const s of [-1, 1]) point(q.set(pos.x + w * s, pos.y, pos.z + w * s * 0.37), 0.5, -1, 0.34);
      if (prev >= 0) idx.push(prev, prev + 1, stem, stem, prev + 1, stem + 1);
      prev = stem;
      if (j <= bare) continue;
      const angle = phi + j * 2.4 + rng.range(-0.4, 0.4),
        // Longest at mid-height; the newest blades, at the tip, are still short.
        l = full * rng.range(0.1, 0.17) * (1 - 0.5 * t ** 6) * (0.75 + 0.25 * Math.sin(t * Math.PI)),
        lift = rng.range(0.25, 0.7),
        hang = rng.range(0.55, 1.15),
        half = cut * full * rng.range(0.0062, 0.0098),
        twist = rng.range(-1.6, 1.6),
        shade = tint * rng.range(0.8, 1.08) * (0.55 + 0.45 * t);
      out.set(Math.cos(angle), 0, Math.sin(angle));
      // The bulb.
      const bulb = p.length / 3;
      for (const [f, r] of bulbs ? ([[0, 0], [0.55, 1], [1.2, 0]] as const) : []) {
        q.copy(pos).addScaledVector(out, 0.011 * f).setY(pos.y + 0.007 * f);
        if (!r) point(q, 0.5, -1, shade * 1.15);
        else
          for (let k = 0; k < 3; k++) {
            const c = (k / 3) * Math.PI * 2;
            point(along.copy(q).add(across.set(-out.z * Math.cos(c), Math.sin(c), out.x * Math.cos(c)).multiplyScalar(0.0036)), 0.5, -1, shade * 1.15);
          }
      }
      for (let k = 0; bulbs && k < 3; k++) {
        const a0 = bulb + 1 + k,
          b0 = bulb + 1 + ((k + 1) % 3);
        idx.push(bulb, a0, b0, bulb + 4, b0, a0);
      }
      last.copy(pos);
      for (let k = 0; k <= segments; k++) {
        const f = k / segments;
        q.copy(pos)
          .addScaledVector(out, 0.011 + l * f * (1 - 0.42 * f))
          .addScaledVector(current, l * 0.55 * f * f);
        q.y += 0.006 + l * (lift * f - hang * f * f) + 0.006 * Math.sin(f * 9 + angle);
        along.subVectors(q, last).normalize();
        last.copy(q);
        across.crossVectors(along, out.y === 0 && Math.abs(along.y) > 0.98 ? current : T.Object3D.DEFAULT_UP).normalize();
        across.applyAxisAngle(along, twist * f + 0.5 * Math.sin(f * 7 + angle));
        const wide = half * Math.min(1, 0.25 + 3.2 * f) * (1 - 0.86 * f ** 3);
        const m = p.length / 3;
        for (const s of [0, 1]) point(out.set(q.x, q.y, q.z).addScaledVector(across, (s * 2 - 1) * wide), s, f, shade);
        out.set(Math.cos(angle), 0, Math.sin(angle));
        if (k) idx.push(m - 2, m - 1, m, m, m - 1, m + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
