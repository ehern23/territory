import * as THREE from "three";
import { skyUniforms } from "../sky/skyState";
import type { FalconPose } from "./pose";

/**
 * Every flight feather and covert, as instances of one card. The skeleton of
 * the wing (shoulder, elbow, wrist, tip) is posed on the CPU once a frame and
 * each feather is laid along it, so the wing really folds: the hand slides
 * under the forearm and the primaries stack like a closed fan.
 *
 * The card's outline is made in the vertex shader, so its edges are true
 * geometry and antialias with the rest of the scene.
 */

type Bone = 0 | 1 | 2;

interface Feather {
  side: 1 | -1 | 0;
  bone: Bone;
  /** Place along the bone, 0 to 1. */
  at: number;
  length: number;
  width: number;
  /** Direction in the wing's plane with the wing open, radians from straight out; folded, they all lie back. */
  open: number;
  fold: number;
  /** Height above the wing's plane: coverts lie over the feathers they cover. */
  lift: number;
  /** How far forward of the bone the quill starts. */
  ahead: number;
  /** 0 rounded … 1 pointed. */
  point: number;
  /** Share of the width on the leading side. */
  lead: number;
  /** 0 covert, 1 secondary, 2 primary, 3 tail. */
  kind: 0 | 1 | 2 | 3;
  /** Place across the tail, -1 to 1. */
  fan: number;
  /** Where it lies with the wing closed: quill, direction and upper side, in body space. */
  rest?: { at: THREE.Vector3; along: THREE.Vector3; up: THREE.Vector3 };
}

/**
 * The closed wing is a shield over the flank. Rather than trusting the folded
 * skeleton to land every feather on the body, each one is laid on a surface
 * just outside it: `z` along the body, `around` from the spine (0) to the side.
 */
function shield(z: number, around: number, over: number, out: THREE.Vector3) {
  const back = THREE.MathUtils.clamp((0.02 - z) / 1.15, 0, 1);
  const front = THREE.MathUtils.clamp((z - 0.02) / 0.34, 0, 1);
  const r = 0.252 - 0.185 * Math.pow(back, 1.25) - 0.055 * front * front + over;
  return out.set(Math.sin(around) * r, -0.02 + 0.055 * back + Math.cos(around) * r, z);
}

function layShut(f: Feather, z0: number, a0: number, z1: number, a1: number, over: number): Feather {
  const at = shield(z0, a0, over, new THREE.Vector3());
  const tip = shield(z1, a1, over + 0.016, new THREE.Vector3());
  const along = tip.sub(at).normalize();
  const mid = (a0 + a1) / 2;
  const up = new THREE.Vector3(Math.sin(mid), Math.cos(mid), 0.1);
  up.addScaledVector(along, -up.dot(along)).normalize();
  f.rest = { at, along, up };
  return f;
}

const RAD = Math.PI / 180;

function wingFeathers(side: 1 | -1): Feather[] {
  const out: Feather[] = [];
  const base = { side, fan: 0 } as const;
  const deg = RAD;
  // Primaries, innermost first. The ninth is the longest: a falcon's wing comes to a point.
  const L = [0.56, 0.58, 0.61, 0.65, 0.71, 0.79, 0.88, 0.96, 1.0, 0.95];
  L.forEach((length, i) => {
    const t = i / 9;
    out.push({ ...base, bone: 2, at: 0.06 + t * 0.94, length, width: 0.175 - t * 0.03, open: (-88 + 76 * Math.pow(t, 0.92)) * RAD, fold: (-91 - 2 * t) * RAD, lift: -0.004 * i - 0.012, ahead: 0, point: 0.3 + 0.6 * t, lead: 0.5 - 0.2 * t, kind: 2 });
    layShut(out[out.length - 1], -0.16 - 0.1 * t, (70 + 26 * t) * deg, -0.2 - length * 0.98, (30 - 4 * t) * deg, 0.004 - 0.0006 * i);
  });
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    out.push({ ...base, bone: 1, at: 0.02 + t * 0.96, length: 0.5 + 0.05 * t, width: 0.165, open: (-101 + 12 * t) * RAD, fold: (-93 + 2 * t) * RAD, lift: 0.004 * (11 - i) * 0.5, ahead: 0, point: 0.12, lead: 0.44, kind: 1 });
    layShut(out[out.length - 1], -0.13 - 0.02 * t, (34 + 62 * t) * deg, -0.63 - 0.03 * t, (30 + 42 * t) * deg, 0.016 - 0.0006 * i);
  }
  // Tertials close the gap between wing and back.
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    out.push({ ...base, bone: 0, at: 0.1 + t * 0.9, length: 0.42 + 0.07 * t, width: 0.17, open: (-106 + 5 * t) * RAD, fold: (-92 + t) * RAD, lift: 0.016 + 0.004 * (5 - i), ahead: 0, point: 0.1, lead: 0.5, kind: 1 });
    layShut(out[out.length - 1], -0.08 - 0.02 * t, (14 + 24 * t) * deg, -0.5 - 0.09 * t, (15 + 18 * t) * deg, 0.026 - 0.001 * i);
  }
  // Four rows of coverts, each shorter and further forward than the last.
  const rows = [
    { n: 9, length: 0.31, width: 0.135, ahead: 0.0, lift: 0.024 },
    { n: 10, length: 0.22, width: 0.12, ahead: 0.028, lift: 0.036 },
    { n: 11, length: 0.165, width: 0.105, ahead: 0.052, lift: 0.046 },
    { n: 12, length: 0.12, width: 0.09, ahead: 0.07, lift: 0.048 },
  ];
  // Closed, every row of coverts lies as two staggered courses, the front ones over the back ones.
  const total = rows.map((row) => Math.round(row.n * 0.8) + row.n + Math.round(row.n * 0.75));
  const placed = rows.map(() => 0);
  const course = [-0.04, 0.05, 0.125, 0.19];
  for (const [r, row] of rows.entries())
    for (const bone of [0, 1, 2] as Bone[]) {
      const n = bone === 2 ? Math.round(row.n * 0.75) : bone === 0 ? Math.round(row.n * 0.8) : row.n;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5 * (r % 2)) / (n - 0.5);
        const open = bone === 2 ? -84 + 58 * t : bone === 1 ? -98 + 10 * t : -104 + 5 * t;
        const scale = bone === 2 ? 1.12 - 0.25 * t : 1;
        out.push({ ...base, bone, at: Math.min(1, 0.02 + t * 0.98), length: row.length * scale, width: row.width, open: open * RAD, fold: -92 * RAD, lift: row.lift - (bone === 2 ? 0.012 : 0) + 0.0015 * ((i * 7) % 3), ahead: row.ahead * (bone === 2 ? 0.55 : 1), point: 0.05, lead: 0.5, kind: 0 });
        const k = placed[r]++;
        const u = k / (total[r] - 1);
        const z0 = course[r] + (k % 2 ? 0.042 : 0) - 0.05 * u * u;
        const around = (10 + (96 - 4 * r) * u) * deg;
        layShut(out[out.length - 1], z0, around, z0 - row.length * 0.97, around * 0.93 + 0.02, 0.026 + 0.006 * r + (k % 2 ? 0.004 : 0));
      }
    }
  return out;
}

function tailFeathers(): Feather[] {
  return Array.from({ length: 12 }, (_, i) => {
    const fan = (i - 5.5) / 5.5;
    return { side: 0, bone: 0, at: 0, length: 0.76 - 0.06 * Math.abs(fan), width: 0.14, open: 0, fold: 0, lift: -0.012 * Math.abs(fan) * 4 + 0.02, ahead: 0, point: 0.08, lead: fan > 0 ? 0.62 : 0.38, kind: 3, fan } as Feather;
  });
}

export const FEATHERS: Feather[] = [...wingFeathers(1), ...wingFeathers(-1), ...tailFeathers()];

/* ------------------------------------------------------------------------ */
/* Skeleton                                                                  */
/* ------------------------------------------------------------------------ */

export const SHOULDER = new THREE.Vector3(0.135, 0.15, 0.17);
export const BONES = [0.4, 0.5, 0.36] as const;
/** Bone directions in the wing's plane (radians from straight out; negative is back), open and folded. */
const OPEN = [-20 * RAD, 24 * RAD, -8 * RAD];
const SHUT = [-84 * RAD, 60 * RAD, -84 * RAD];
/** Folded, the wing hangs against the flank: its upper side turns outward. */
const SHUT_ROLL = -64 * RAD;

const mix = THREE.MathUtils.lerp;

interface Frame {
  out: THREE.Vector3;
  fwd: THREE.Vector3;
  up: THREE.Vector3;
}
const frame = (): Frame => ({ out: new THREE.Vector3(), fwd: new THREE.Vector3(), up: new THREE.Vector3() });

export interface WingJoints {
  points: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  frames: [Frame, Frame, Frame];
}

export const makeJoints = (): WingJoints => ({
  points: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
  frames: [frame(), frame(), frame()],
});

/** Turn out/up about the forward axis by `roll`, then everything about `out` by `pitch`. */
function setFrame(f: Frame, roll: number, pitch: number) {
  f.out.set(Math.cos(roll), Math.sin(roll), 0);
  f.up.set(-Math.sin(roll), Math.cos(roll), 0);
  f.fwd.set(0, 0, 1);
  if (pitch) {
    const c = Math.cos(pitch);
    const s = Math.sin(pitch);
    const u = f.up;
    const w = f.fwd;
    const ux = u.x, uy = u.y, uz = u.z;
    u.set(ux * c - w.x * s, uy * c - w.y * s, uz * c - w.z * s);
    w.set(w.x * c + ux * s, w.y * c + uy * s, w.z * c + uz * s);
  }
}

/** The right wing's joints for a pose (the left is its mirror). */
export function poseWing(p: FalconPose, j: WingJoints) {
  const fold = p.fold;
  // Each joint closes a little after the one before it, as a wing does.
  const f = [THREE.MathUtils.smootherstep(fold, 0, 0.9), THREE.MathUtils.smootherstep(fold, 0.02, 0.96), THREE.MathUtils.smootherstep(fold, 0.08, 1)];
  const flap = p.flap;
  const rolls = [flap, flap * 0.92 + p.hand * 0.35, flap * 0.8 + p.hand];
  j.points[0].copy(SHOULDER);
  for (let b = 0; b < 3; b++) {
    setFrame(j.frames[b], mix(rolls[b], SHUT_ROLL, f[0]), mix(p.twist * (0.4 + 0.3 * b), 0, f[0]));
    const a = mix(OPEN[b] + p.sweep * (b === 2 ? -1.2 : b === 1 ? 0.25 : -0.5), SHUT[b], f[b]);
    const { out, fwd } = j.frames[b];
    j.points[b + 1].copy(j.points[b]).addScaledVector(out, Math.cos(a) * BONES[b]).addScaledVector(fwd, Math.sin(a) * BONES[b]);
    // Folded, the hand tucks in under the forearm rather than through it.
    if (b === 2) j.points[3].addScaledVector(j.frames[b].up, -0.03 * f[2]);
  }
}

const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const P = new THREE.Vector3();
const M = new THREE.Matrix4();

/** Lay every feather on the posed skeleton. */
export function layFeathers(mesh: THREE.InstancedMesh, p: FalconPose, j: WingJoints) {
  const fold = THREE.MathUtils.smootherstep(p.fold, 0.04, 1);
  const shut = THREE.MathUtils.smootherstep(p.fold, 0.35, 1);
  for (let i = 0; i < FEATHERS.length; i++) {
    const f = FEATHERS[i];
    if (f.kind === 3) {
      const yaw = f.fan * mix(0.035, 0.62, p.tail);
      const c = Math.cos(p.tailPitch);
      const s = Math.sin(p.tailPitch);
      Y.set(Math.sin(yaw), -s * Math.cos(yaw), -c * Math.cos(yaw)).normalize();
      Z.set(f.fan * 0.16, c, -s).normalize();
      X.crossVectors(Y, Z).normalize();
      Z.crossVectors(X, Y);
      P.set(f.fan * 0.045, 0.028 + f.lift, -0.52);
    } else {
      const { out, fwd, up } = j.frames[f.bone];
      const a = mix(f.open + p.sweep * (f.bone === 2 ? -1.25 * f.at : -0.15), f.fold, fold);
      Y.copy(out).multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a));
      // Folded, the tips rise toward the tail and meet over it.
      if (fold > 0) Y.addScaledVector(out, -fold * (f.bone === 2 ? 0.2 : 0.12 + 0.1 * f.at)).addScaledVector(up, -fold * (f.kind === 2 ? 0.16 : 0.14));
      Y.normalize();
      // A shingle's tilt: each feather's inner edge slips under its neighbour.
      X.crossVectors(Y, up).normalize();
      Z.crossVectors(X, Y).normalize();
      const tilt = f.kind === 0 ? 0.1 : 0.07;
      Z.addScaledVector(X, tilt).normalize();
      X.crossVectors(Y, Z).normalize();
      Z.crossVectors(X, Y).normalize();
      P.copy(j.points[f.bone]).lerp(j.points[f.bone + 1], f.at).addScaledVector(up, f.lift * mix(1, 0.8, fold)).addScaledVector(fwd, f.ahead * mix(1, 0.55, fold)).addScaledVector(out, -fold * f.ahead * 0.9);
      if (f.rest && shut > 0) {
        P.lerp(f.rest.at, shut);
        Y.lerp(f.rest.along, shut).normalize();
        Z.lerp(f.rest.up, shut);
        X.crossVectors(Y, Z).normalize();
        Z.crossVectors(X, Y).normalize();
      }
      if (f.side < 0) {
        P.x = -P.x;
        Y.x = -Y.x;
        Z.x = -Z.x;
        X.crossVectors(Y, Z);
      }
    }
    M.makeBasis(X.multiplyScalar(f.width), Y.multiplyScalar(f.length), Z);
    M.setPosition(P);
    mesh.setMatrixAt(i, M);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/* ------------------------------------------------------------------------ */
/* Drawing                                                                   */
/* ------------------------------------------------------------------------ */

const ACROSS = 6;
const ALONG = 16;

export function featherGeometry() {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= ALONG; j++) {
    // Rows gather toward the tip, where the outline turns fastest.
    const v = 1 - Math.pow(1 - j / ALONG, 1.7);
    for (let i = 0; i <= ACROSS; i++) pos.push((i / ACROSS) * 2 - 1, v, 0);
  }
  const w = ACROSS + 1;
  for (let j = 0; j < ALONG; j++) for (let i = 0; i < ACROSS; i++) idx.push(j * w + i, j * w + i + 1, (j + 1) * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setIndex(idx);
  const n = FEATHERS.length;
  const a = new Float32Array(n * 4);
  const b = new Float32Array(n * 2);
  FEATHERS.forEach((f, i) => {
    // Mirrored wings swap which edge leads.
    a.set([f.point, f.side < 0 ? 1 - f.lead : f.lead, f.kind, (i * 0.618034) % 1], i * 4);
    b.set([f.kind === 2 ? f.at : 0, f.side], i * 2);
  });
  g.setAttribute("aFeather", new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute("aPlace", new THREE.InstancedBufferAttribute(b, 2));
  return g;
}

/** The load on the wing bends the long feathers: up on the downstroke, down on the way back. */
export interface FeatherUniforms {
  uLoad: { value: number };
}

export function featherMaterial(uniforms: FeatherUniforms) {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.74, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.85 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uNight: skyUniforms.uNight, uLightDir: skyUniforms.uLightDir, uLightColor: skyUniforms.uLightColor });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute vec4 aFeather;
        attribute vec2 aPlace;
        uniform float uLoad;
        varying vec2 vVane;
        varying vec3 vPlume;
        float outline(float v, float point) {
          float quill = smoothstep(-0.12, 0.2, v);
          float tip = 1.0 - v;
          float round = sqrt(clamp(1.0 - pow(clamp(1.0 - tip / 0.2, 0.0, 1.0), 2.0), 0.0, 1.0));
          float sharp = pow(clamp(tip / 0.62, 0.0, 1.0), 0.62);
          return quill * mix(round, sharp, point);
        }`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        /* glsl */ `
        float vaneW = outline(position.y, aFeather.x);
        float flex = (aFeather.z > 1.5 && aFeather.z < 2.5 ? 0.17 * (0.4 + aPlace.x) : aFeather.z > 0.5 ? 0.05 : 0.0) * uLoad;
        float rest = aFeather.z < 0.5 ? -0.035 : -0.03;
        vec3 objectNormal = normalize(vec3(position.x * 0.34, -2.0 * (flex + rest) * position.y, 1.0));`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        // x: -1 to 1 across; the shaft sits at aFeather.y of the width.
        float acrossV = position.x < 0.0 ? position.x * aFeather.y : position.x * (1.0 - aFeather.y);
        vec3 transformed = vec3(acrossV * vaneW, position.y, 0.0);
        transformed.z = -0.016 * position.x * position.x * vaneW + (flex + rest) * position.y * position.y;
        vVane = position.xy;
        vPlume = vec3(aFeather.z, aFeather.w, aPlace.x);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform float uNight;
        varying vec2 vVane;
        varying vec3 vPlume;`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          vec3 ivory = vec3(0.905, 0.88, 0.83);
          vec3 slate = vec3(0.075, 0.09, 0.11);
          float x = abs(vVane.x);
          float y = vVane.y;
          float kind = vPlume.x;
          float id = vPlume.y;
          float mark = 0.0;
          if (kind < 0.5) {
            // Coverts: one arrowhead near the tip, like ink laid with a brush.
            float arrow = 1.0 - smoothstep(0.035, 0.1, abs(y - 0.91 + x * 0.2));
            mark = arrow * smoothstep(1.0, 0.55, x) * step(0.18, id) * 0.82;
          } else if (kind < 1.5) {
            float bars = smoothstep(0.62, 0.9, sin(y * 24.0 - x * 2.2 + id * 1.5));
            mark = bars * smoothstep(0.95, 0.4, x) * smoothstep(0.25, 0.45, y) * smoothstep(0.98, 0.86, y) * 0.62;
          } else if (kind < 2.5) {
            // The wing's point is dipped in slate, with a pale edge on every feather.
            float dip = smoothstep(0.6, 0.9, y + 0.16 * vPlume.z - 0.1 * x) * smoothstep(0.08, 0.5, vPlume.z);
            float bars = smoothstep(0.66, 0.92, sin(y * 27.0 + id * 2.0)) * smoothstep(0.9, 0.2, x) * smoothstep(0.2, 0.4, y) * (1.0 - dip);
            mark = max(dip * 0.93 * smoothstep(1.02, 0.86, x), bars * 0.5);
          } else {
            mark = smoothstep(0.72, 0.94, sin(y * 25.0 + id)) * smoothstep(0.98, 0.5, x) * smoothstep(0.2, 0.4, y) * smoothstep(1.0, 0.9, y) * 0.34;
          }
          float shaft = 1.0 - smoothstep(0.02, 0.07, x);
          // Barbs: fine lines swept toward the tip, gone before they can shimmer.
          float b = (y * 90.0 - x * 26.0);
          float near = 1.0 - smoothstep(0.25, 0.9, fwidth(b));
          float barb = mix(1.0, 0.94 + 0.06 * sin(b * 6.2831853), near);
          vec3 col = mix(ivory, slate, mark);
          col *= barb * (0.95 + 0.08 * id) * (1.0 - 0.18 * smoothstep(0.35, 0.0, y));
          col = mix(col, col * 0.78, shaft * 0.7);
          // A soft shadow under the edge of the neighbour that lies over this one.
          col *= 1.0 - 0.16 * smoothstep(0.55, 1.0, x);
          diffuseColor.rgb = col;
        }`,
      )
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        float rimF = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6);
        outgoingLight += diffuseColor.rgb * (rimF * (0.12 + 0.2 * uNight) + uNight * 0.2) * vec3(0.94, 0.97, 1.06);
        #if NUM_DIR_LIGHTS > 0
        {
          // Against the light a spread wing glows: the vanes are thin.
          vec3 toEye = normalize(vViewPosition);
          float through = max(0.0, dot(-toEye, directionalLights[0].direction));
          float back = max(0.0, -dot(normal, directionalLights[0].direction));
          outgoingLight += diffuseColor.rgb * directionalLights[0].color * (0.1 * back + 0.16 * back * through * through);
        }
        #endif
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => "territory-falcon-feather-v1";
  return m;
}
