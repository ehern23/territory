import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { skyUniforms } from "../sky/skyState";
import { floraGlobals } from "../flora/floraMaterials";

/**
 * The falcon's body: a white gyrfalcon, modelled to be looked at from a few
 * metres away. Head, neck and body are one unbroken surface, bent at the neck
 * in the vertex shader, so there is never a seam where a head was stuck on.
 * Its feathers are drawn in the fragment shader: rows that overlap toward the
 * tail, each with its own soft edge and, on the back, its own dark chevron.
 *
 * Model space: forward is +Z, up is +Y, the body about one unit long. The
 * flight feathers are separate (feathers.ts).
 */

/** Where the neck bends, and how far along it the bend has fully taken. */
export const NECK = new THREE.Vector3(0, 0.02, 0.27);
const NECK_FROM = 0.12;
const NECK_TO = 0.46;

export const PLUMAGE = { ivory: "#f3efe6", shade: "#cfc9be", slate: "#4a5058", cere: "#e0b13c", bill: "#5b6670", foot: "#d9ac3d", talon: "#16181a" };

/** Cross-sections from tail base to face: z, half-width, half-height, centre height. */
const SECTIONS: [number, number, number, number][] = [
  [-0.66, 0.02, 0.016, 0.03],
  [-0.6, 0.07, 0.05, 0.025],
  [-0.48, 0.13, 0.105, 0.01],
  [-0.32, 0.185, 0.165, -0.01],
  [-0.12, 0.232, 0.22, -0.025],
  [0.06, 0.25, 0.245, -0.03],
  [0.19, 0.242, 0.238, -0.018],
  [0.28, 0.212, 0.206, 0.004],
  [0.35, 0.18, 0.176, 0.02],
  [0.41, 0.16, 0.158, 0.032],
  [0.48, 0.156, 0.152, 0.04],
  [0.55, 0.152, 0.142, 0.04],
  [0.61, 0.132, 0.12, 0.032],
  [0.66, 0.1, 0.09, 0.02],
  [0.695, 0.062, 0.058, 0.01],
  [0.715, 0.01, 0.01, 0.004],
];

function catmull(p0: number, p1: number, p2: number, p3: number, t: number) {
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
}

function section(k: number) {
  const f = k * (SECTIONS.length - 1);
  const i = Math.min(SECTIONS.length - 2, Math.floor(f));
  const at = (j: number) => SECTIONS[Math.max(0, Math.min(SECTIONS.length - 1, j))];
  const t = f - i;
  return [0, 1, 2, 3].map((c) => catmull(at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c], t));
}

export function bodyGeometry(rings = 84, sides = 48) {
  const pos: number[] = [];
  const around: number[] = [];
  const along: number[] = [];
  const bend: number[] = [];
  const index: number[] = [];
  const rows = Array.from({ length: rings + 1 }, (_, r) => section(r / rings));
  // Distance from the face, measured over the back: the feathers run this way.
  const run = new Array<number>(rings + 1).fill(0);
  for (let r = rings - 1; r >= 0; r--) run[r] = run[r + 1] + Math.hypot(rows[r][0] - rows[r + 1][0], rows[r][2] - rows[r + 1][2]);
  for (let r = 0; r <= rings; r++) {
    const [z, rx, ry, cy] = rows[r];
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2 - Math.PI; // 0 is the spine, ±π the belly
      const belly = Math.max(0, -Math.cos(a));
      // A falcon carries its weight high in the chest.
      const keel = 1 + belly * 0.1 * Math.exp(-((z - 0.16) ** 2) / 0.05);
      pos.push(Math.sin(a) * Math.max(0.001, rx), cy + Math.cos(a) * Math.max(0.001, ry) * keel, z);
      around.push(a);
      along.push(run[r]);
      bend.push(THREE.MathUtils.smoothstep(z, NECK_FROM, NECK_TO));
    }
  }
  const w = sides + 1;
  for (let r = 0; r < rings; r++)
    for (let s = 0; s < sides; s++) {
      const a = r * w + s;
      index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aAround", new THREE.Float32BufferAttribute(around, 1));
  g.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 1));
  g.setAttribute("aBend", new THREE.Float32BufferAttribute(bend, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  // The two edges of the sheet meet under the belly: share their normals.
  const n = g.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const u = new THREE.Vector3();
  for (let r = 0; r <= rings; r++) {
    v.fromBufferAttribute(n, r * w);
    u.fromBufferAttribute(n, r * w + sides);
    v.add(u).normalize();
    n.setXYZ(r * w, v.x, v.y, v.z);
    n.setXYZ(r * w + sides, v.x, v.y, v.z);
  }
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.5);
  return g;
}

/** Light a white bird keeps at night: enough moon on it that the guide is never lost. */
const NIGHT_FILL = /* glsl */ `
  float rimF = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6);
  outgoingLight += diffuseColor.rgb * (rimF * (0.16 + 0.22 * uNight) + uNight * 0.2) * vec3(0.94, 0.97, 1.06);
`;

const FEATHER_ROWS = /* glsl */ `
  float h11(float p) { return fract(sin(p * 127.1) * 43758.5453); }
  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  /** The feather covering p (rows run down +y). xy: place on the feather, z: shadow of the one above, w: id. */
  vec4 featherAt(vec2 p) {
    float y0 = floor(p.y) - 1.0;
    float shade = 0.0;
    for (int k = 0; k < 2; k++) {
      float row = y0 + float(k);
      float sx = p.x + 0.5 * mod(row, 2.0);
      float col = floor(sx);
      float x = fract(sx) - 0.5;
      float y = p.y - row;
      float tip = 1.0 + 0.62 * sqrt(max(0.0, 1.0 - 4.0 * x * x)) + 0.08 * (h21(vec2(col, row)) - 0.5);
      if (y < tip) return vec4(x, y / tip, shade, h21(vec2(col + 17.0, row + 3.0)));
      shade = max(shade, exp(-(y - tip) * 5.5));
    }
    float row = y0 + 2.0;
    float sx = p.x + 0.5 * mod(row, 2.0);
    return vec4(fract(sx) - 0.5, max(0.0, p.y - row) / 1.6, shade, h21(vec2(floor(sx) + 17.0, row + 3.0)));
  }
`;

export interface BodyUniforms {
  uHead: { value: THREE.Vector4 };
  uBreath: { value: number };
  /** The neck drawn in, in body space: a perched bird carries its head over its shoulders. */
  uTuck: { value: THREE.Vector3 };
}

export function bodyMaterial(uniforms: BodyUniforms) {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.82, metalness: 0, envMapIntensity: 0.85 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uNight: skyUniforms.uNight, uTime: floraGlobals.uTime });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute float aAround;
        attribute float aAlong;
        attribute float aBend;
        uniform vec4 uHead;
        uniform float uBreath;
        uniform vec3 uTuck;
        varying vec2 vPlume;
        varying float vBend;
        vec4 neckTurn(float w) { return normalize(mix(vec4(0.0, 0.0, 0.0, 1.0), uHead, w)); }
        vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
        `,
      )
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n vec4 turn = neckTurn(aBend);\n objectNormal = qrot(turn, objectNormal);")
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        vec3 transformed = vec3(position);
        // Breathing lifts the chest, barely.
        transformed += normal * uBreath * 0.008 * exp(-pow((position.z - 0.12) / 0.22, 2.0));
        vec3 pivot = vec3(${NECK.x.toFixed(3)}, ${NECK.y.toFixed(3)}, ${NECK.z.toFixed(3)});
        transformed = qrot(turn, transformed - pivot) + pivot + uTuck * aBend;
        vPlume = vec2(aAround, aAlong);
        vBend = aBend;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uNight;\nvarying vec2 vPlume;\nvarying float vBend;\n${FEATHER_ROWS}`)
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          vec3 ivory = vec3(0.905, 0.88, 0.83);
          vec3 slate = vec3(0.085, 0.1, 0.12);
          float back = smoothstep(-0.25, 0.55, cos(vPlume.x));
          float body = 1.0 - smoothstep(0.15, 0.75, vBend);
          // Small soft feathers on the head, broad ones down the back.
          vec2 p = vec2(vPlume.x / 6.2831853 * 26.0, vPlume.y * mix(34.0, 19.0, body));
          float fine = fwidth(p.x) + fwidth(p.y);
          float near = 1.0 - smoothstep(0.35, 1.3, fine);
          vec4 f = featherAt(p);
          float edge = smoothstep(0.62, 1.0, f.y);
          float lit = mix(1.0, (0.86 + 0.2 * f.y) * (1.0 - 0.29 * f.z), near * mix(0.55, 1.0, body));
          // Arrowheads near the tip of each back feather; only flecks on the breast.
          float arrow = 1.0 - smoothstep(0.05, 0.13, abs(f.y - 0.74 + abs(f.x) * 0.55));
          float shaft = 1.0 - smoothstep(0.015, 0.06, abs(f.x));
          float density = body * mix(0.0, 0.86 * step(0.1, f.w), back);
          // A few drops of ink on the breast.
          float drop = (1.0 - smoothstep(0.03, 0.1 * smoothstep(0.5, 0.9, f.y) + 0.031, abs(f.x))) * smoothstep(0.5, 0.62, f.y) * (1.0 - smoothstep(0.9, 0.99, f.y)) * step(0.52, f.w) * body * (1.0 - back) * 0.61;
          float streak = (1.0 - body) * 0.2 * step(0.62, f.w) * shaft * smoothstep(0.2, 0.7, f.y) * smoothstep(0.1, 0.5, cos(vPlume.x));
          float mark = max(max(arrow * density, drop), max(streak, shaft * 0.16 * body * back));
          vec3 col = mix(ivory, slate, mix(density * 0.24, mark, near));
          // Cream warms the edges and the breast, where light comes through the down.
          col = mix(col, col * vec3(1.03, 0.985, 0.92), edge * 0.6);
          diffuseColor.rgb = col * lit;
        }`,
      )
      .replace("#include <opaque_fragment>", `${NIGHT_FILL}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "territory-falcon-body-v1";
  return m;
}

/* ------------------------------------------------------------------------ */
/* Face, legs and feet                                                       */
/* ------------------------------------------------------------------------ */

function tint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, tip?: THREE.ColorRepresentation, axis: "x" | "y" | "z" = "z", a = 0, b = 1) {
  const c = new THREE.Color(color);
  const t = tip === undefined ? c : new THREE.Color(tip);
  const p = g.attributes.position as THREE.BufferAttribute;
  const out = new Float32Array(p.count * 3);
  const mix = new THREE.Color();
  const pick = { x: (i: number) => p.getX(i), y: (i: number) => p.getY(i), z: (i: number) => p.getZ(i) }[axis];
  for (let i = 0; i < p.count; i++) {
    mix.copy(c).lerp(t, THREE.MathUtils.clamp((pick(i) - a) / (b - a), 0, 1));
    out.set([mix.r, mix.g, mix.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(out, 3));
  g.deleteAttribute("uv");
  return g.index ? g.toNonIndexed() : g;
}

/** A tapering tube through points, flattened sideways by `flat`. */
function horn(points: [number, number, number, number][], flat = 1, sides = 14, steps = 22) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const pos: number[] = [];
  const idx: number[] = [];
  const side = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = curve.getPoint(t);
    const dir = curve.getTangent(t);
    const up = new THREE.Vector3().crossVectors(dir, side).normalize();
    const f = t * (points.length - 1);
    const j = Math.min(points.length - 2, Math.floor(f));
    const r = THREE.MathUtils.lerp(points[j][3], points[j + 1][3], f - j);
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const x = Math.cos(a) * r * flat;
      const y = Math.sin(a) * r;
      pos.push(c.x + side.x * x + up.x * y, c.y + side.y * x + up.y * y, c.z + side.z * x + up.z * y);
    }
  }
  const w = sides + 1;
  for (let i = 0; i < steps; i++) for (let s = 0; s < sides; s++) idx.push(i * w + s, i * w + s + 1, (i + 1) * w + s, i * w + s + 1, (i + 1) * w + s + 1, (i + 1) * w + s);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function blob(radii: [number, number, number], at: [number, number, number], rot: [number, number, number] = [0, 0, 0], detail: [number, number] = [18, 14]) {
  const g = new THREE.SphereGeometry(1, ...detail);
  g.scale(...radii);
  g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
  g.translate(...at);
  return g;
}

/** Bill, cere, eye rings and brows: everything on the head that is not feather or eye. */
export function faceGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tint(horn([[0, 0.014, 0.665, 0.05], [0, 0.022, 0.712, 0.044], [0, 0.01, 0.752, 0.031], [0, -0.02, 0.775, 0.017], [0, -0.052, 0.772, 0.002]], 0.78), "#8b97a0", "#23282d", "z", 0.7, 0.775));
  parts.push(tint(horn([[0, -0.024, 0.655, 0.03], [0, -0.028, 0.705, 0.022], [0, -0.026, 0.74, 0.006]], 0.95), "#7d8890", "#3a4147", "z", 0.67, 0.74));
  // The cere: bare yellow skin where bill meets face.
  parts.push(tint(blob([0.045, 0.041, 0.026], [0, 0.021, 0.688], [-0.2, 0, 0]), PLUMAGE.cere));
  for (const s of [1, -1]) {
    parts.push(tint(blob([0.005, 0.007, 0.008], [s * 0.031, 0.033, 0.708]), "#2a2a26", undefined, "z"));
    const ring = new THREE.TorusGeometry(0.0345, 0.0062, 10, 32);
    ring.rotateY(s * 0.98).rotateX(-0.04);
    ring.translate(s * 0.1235, 0.052, 0.598);
    parts.push(tint(ring, PLUMAGE.cere));
    // The brow is what gives a falcon its look: a ridge that runs from the crown to the bill.
    parts.push(tint(horn([[s * 0.142, 0.07, 0.52, 0.008], [s * 0.14, 0.094, 0.565, 0.02], [s * 0.122, 0.092, 0.612, 0.018], [s * 0.085, 0.066, 0.655, 0.006]], 1.1, 10, 16), "#efeae0", "#ded8cc", "z", 0.55, 0.64));
  }
  return mergeGeometries(parts)!;
}

export function eyeGeometry() {
  return mergeGeometries([1, -1].map((s) => blob([0.034, 0.0345, 0.0345], [s * 0.1125, 0.051, 0.592], [0, 0, 0], [24, 18])))!;
}
/** A fixed catch of light in each eye; without it a dark eye is a hole. */
export function glintGeometry() {
  return mergeGeometries([1, -1].map((s) => blob([0.008, 0.008, 0.008], [s * 0.1325, 0.065, 0.616], [0, 0, 0], [10, 8])))!;
}

/** One foot, gripping: origin at the ball of the foot, toes forward, talons curled down. */
export function footGeometry(onStone = false) {
  const parts: THREE.BufferGeometry[] = [];
  const toe = (yaw: number, len: number) => {
    const at = (d: number, y: number): [number, number, number] => [
      Math.sin(yaw) * d,
      onStone ? .009 + .46 * y + .031 * Math.sin(d / len * 1.6) : y,
      Math.cos(yaw) * d,
    ];
    const g = horn([[...at(0, 0.022), 0.021], [...at(len * 0.5, 0.03), 0.018], [...at(len * 0.85, 0.008), 0.016], [...at(len, -0.026), 0.012]], 1, 9, 12);
    parts.push(tint(g, PLUMAGE.foot));
    const t = horn([[...at(len * 0.98, -0.02), 0.011], [...at(len * 1.1, -0.052), 0.007], [...at(len * 1.04, -0.088), 0.0015]], 1, 8, 8);
    parts.push(tint(t, PLUMAGE.talon));
  };
  toe(0, 0.15);
  toe(0.62, 0.12);
  toe(-0.62, 0.12);
  toe(Math.PI, 0.09);
  parts.push(tint(horn([[0, 0.02, 0, 0.022], [0, 0.07, -0.012, 0.019], [0, 0.15, -0.02, 0.021]], 1, 9, 8), PLUMAGE.foot));
  return mergeGeometries(parts)!;
}

/** A feathered thigh along +Y, hip at the origin, one unit long. */
export function thighGeometry() {
  const g = horn([[0, 0.02, 0, 0.1], [0, 0.3, 0, 0.1], [0, 0.65, 0, 0.066], [0, 0.95, 0, 0.034], [0, 1.06, 0, 0.012]], 0.85, 16, 18);
  return tint(g, "#e9e4d9", "#f7f4ec", "y", 0, 1);
}

export function plainMaterial(name: string, roughness: number) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0, envMapIntensity: 0.9 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = skyUniforms.uNight;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uNight;")
      .replace("#include <opaque_fragment>", `${NIGHT_FILL}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `territory-falcon-${name}-v1`;
  return m;
}
