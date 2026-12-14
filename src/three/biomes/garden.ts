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
export function stilts(seed: number) {
  const rng = createRng(seed),
    p: number[] = [],
    idx: number[] = [];
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4 + rng.range(-0.29, 0.29),
      b = rng.range(-0.55, 0.55),
      h = rng.range(6, 13),
      d = rng.range(5, 12);
    for (let j = 0; j <= 8; j++) {
      const t = j / 8,
        u = d * Math.sin(t * 1.51),
        r = 0.64 - 0.39 * t;
      const x = u * Math.cos(a + b * t + 0.09 * Math.sin(t * 7 + i)),
        z = u * Math.sin(a + b * t + 0.09 * Math.sin(t * 7 + i)),
        y = h * (1 - t * t) - 1.4 * t + Math.sin(t * 7) * 0.4;
      for (let k = 0; k < 6; k++) {
        const f = (k * Math.PI) / 3,
          v = p.length / 3;
        p.push(x + r * Math.cos(f), y + r * Math.sin(f - a) * (0.8 - t), z + r * Math.sin(f));
        const w = k === 5 ? v - 5 : v + 1;
        if (j) idx.push(v - 6, w - 6, w, w, v, v - 6);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Account trees are large enough to walk under. Follow each prop root with a
// tapering ring and let smaller braces split off toward the mud.
export function propRoots(seed: number) {
  const rng = createRng(seed),
    parts: T.BufferGeometry[] = [];
  function limb(points: T.Vector3[], radius: number, steps: number) {
    const path = new T.CatmullRomCurve3(points);
    const tube = new T.TubeGeometry(path, steps, radius, 10, false);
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
        .multiplyScalar((1 - 0.67 * t) * (0.98 + 0.08 * Math.cos(t * 11 + angle * Math.PI * 6)))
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
      d = rng.range(4, 12);
    const at = (r: number, y: number, turn: number) => new T.Vector3(r * Math.cos(a + turn), y, r * Math.sin(a + turn));
    const elbow = at(0.58 * d, h * 0.68, rng.range(-0.26, 0.26));
    limb(
      [
        at(0.18, h, 0),
        at(0.3 * d, h * 0.88, 0.06),
        elbow,
        at(0.83 * d, h * 0.36, rng.range(-0.23, 0.23)),
        at(d, -1.8, rng.range(-0.31, 0.31)),
      ],
      rng.range(0.41, 0.82),
      19,
    );
    if (i % 3 !== 1)
      limb([elbow, at(0.63 * d, 0.46 * h, 0.21), at(0.69 * d, 0.22 * h, 0.39), at(0.78 * d, -1.4, 0.54)], 0.31, 11);
  }
  const roots = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return roots;
}

// Each blade is a curved ribbon, twisting about its stipe, with a narrower tip.
export function fronds(seed: number, n: number, steps: number) {
  const rng = createRng(seed),
    p: number[] = [],
    idx: number[] = [],
    colors: number[] = [];
  const pos = new T.Vector3();
  function point(x: number, y: number, z: number, intensity: number) {
    p.push(x, y, z);
    colors.push(intensity, intensity * (1.05 + y * 0.002), intensity * 0.24);
  }
  for (let i = 0; i < n; i++) {
    const phi = i * 2.4,
      h = i === 0 ? 1 : rng.range(0.57, 1),
      width = rng.range(0.06, 0.2),
      tint = rng.range(0.56, 1);
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        y = h * t,
        a = phi + t * 4,
        u = t * width,
        v = p.length / 3;
      pos.set(u * Math.cos(phi) + 0.023 * Math.sin(a * 2) * t, y, u * Math.sin(phi) + 0.035 * Math.sin(a) * t);
      const w = 0.004 * (1 - 0.45 * t);
      for (const s of [-1, 1]) point(pos.x + w * s, pos.y, pos.z + w * s * 0.37, 0.36);
      const prev = v - (j > Math.ceil(0.12 * steps) + 1 ? 12 : 2);
      if (j) idx.push(prev, prev + 1, v, v, prev + 1, v + 1);
      if (j <= Math.ceil(0.12 * steps)) continue;
      const angle = phi + j * 2.4,
        l = rng.range(0.068, 0.165),
        dy = rng.range(0.03, 0.125);
      for (let k = 0; k <= 4; k++) {
        const f = k / 4,
          ang = angle + 0.6 * f,
          x = pos.x + l * f * Math.cos(ang),
          z = pos.z + l * f * Math.sin(ang),
          m = p.length / 3;
        const half = (0.001 + 0.017 * Math.sin(f * 3.14)) * (0.7 + 0.6 * t);
        for (const s of [-1, 1])
          point(
            x + s * half * Math.sin(ang),
            y + f * dy + 0.02 * Math.sin(f * 4.8) + s * half * Math.cos(f * 5),
            z - s * half * Math.cos(ang),
            tint * (0.45 + 0.55 * t) * (0.85 + 0.15 * s),
          );
        if (k) idx.push(m - 2, m - 1, m, m, m - 1, m + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
