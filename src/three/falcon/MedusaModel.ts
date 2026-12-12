import * as THREE from "three";
import { createRng } from "@/lib/random";
import { skyUniforms } from "../sky/skyState";
import type { GuideBody, GuideMotion } from "./body";
import { restPose, type FalconPose } from "./pose";

/**
 * The messenger of the alien forest: a medusa that swims the air. A glass
 * bell that lights from inside, frilled arms that hold the letter, and long
 * threads that trail behind every turn. One light runs round its rim and
 * down its threads on each pulse, so it reads as neon at any hour and as a
 * lantern at night.
 */

const THREADS = 26;
const SEGMENTS = 56;

const COMMON = /* glsl */ `
  uniform float uTime;
  uniform float uBeat;
  uniform float uPower;
  uniform vec3 uDrag;
  /** The squeeze: quick in, slow out. */
  float pulseAt(float phase) {
    float p = fract(phase);
    return p < 0.3 ? smoothstep(0.0, 0.3, p) : 1.0 - smoothstep(0.3, 1.0, p);
  }
`;

const bellVertex = /* glsl */ `
  ${COMMON}
  attribute float aDown;
  varying float vDown;
  varying vec3 vNormalV;
  varying vec3 vView;
  varying float vAround;
  varying float vPulse;
  void main() {
    vDown = aDown;
    vAround = atan(position.z, position.x);
    float pulse = pulseAt(uBeat - aDown * 0.1) * (0.35 + 0.65 * uPower);
    vPulse = pulse;
    vec3 p = position;
    // The rim closes and the crown rises; a ripple of soft lobes runs round the skirt.
    float skirt = smoothstep(0.25, 1.0, aDown);
    p.xz *= 1.0 - pulse * 0.3 * skirt + 0.02 * sin(vAround * 8.0 + uTime * 1.4) * skirt;
    p.y *= 1.0 + pulse * 0.16;
    p.y -= skirt * skirt * 0.03 * sin(vAround * 16.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vNormalV = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const bellFragment = /* glsl */ `
  uniform float uNight;
  uniform float uTime;
  uniform float uBeat;
  uniform float uInner;
  varying float vDown;
  varying vec3 vNormalV;
  varying vec3 vView;
  varying float vAround;
  varying float vPulse;
  void main() {
    float facing = abs(dot(normalize(vNormalV), normalize(vView)));
    float rim = pow(1.0 - facing, 2.2);
    vec3 violet = vec3(0.36, 0.16, 1.0);
    vec3 cyan = vec3(0.05, 0.85, 1.0);
    vec3 rose = vec3(1.0, 0.16, 0.72);
    vec3 col = mix(violet, cyan, smoothstep(0.1, 0.85, vDown));
    // Sixteen fine canals, crown to rim.
    float canal = pow(abs(cos(vAround * 8.0)), 26.0) * smoothstep(0.12, 0.4, vDown);
    col = mix(col, rose, canal * 0.65);
    // Lanterns round the rim, lit in turn.
    float lantern = pow(abs(cos(vAround * 12.0)), 18.0) * smoothstep(0.9, 0.97, vDown);
    float run = 0.5 + 0.5 * sin(vAround * 3.0 - uBeat * 6.2832);
    float light = 0.35 + rim * 1.7 + canal * 0.6 + vPulse * 0.5;
    // The eye opens at night, so the same glow needs less light to keep its colour.
    col = (col * light * 0.85 + mix(rose, vec3(1.0, 0.8, 0.5), run) * lantern * (1.6 + 2.6 * run)) * mix(1.0, 0.5, uNight);
    float alpha = clamp(0.2 + rim * 0.75 + canal * 0.3 + lantern + vPulse * 0.08, 0.0, 0.96);
    gl_FragColor = vec4(col, alpha * mix(1.0, 0.5, uInner));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const threadVertex = /* glsl */ `
  ${COMMON}
  attribute float aAlong;
  attribute vec4 aThread;
  varying float vAlong;
  varying float vTint;
  varying float vRun;
  varying float vEdge;
  void main() {
    vEdge = clamp(aThread.w - 1.0, 0.0, 1.0);
    // aThread: root angle, phase, length, 0 a thread / 1 to 2 an arm, middle to edge.
    vAlong = aAlong;
    vTint = aThread.y;
    float pulse = pulseAt(uBeat - aAlong * 0.55) * (0.35 + 0.65 * uPower);
    vec3 p = position;
    float root = 1.0 - pulseAt(uBeat - 0.1) * (0.35 + 0.65 * uPower) * 0.3;
    p.xz *= mix(root, 1.0 - pulse * 0.25, aAlong);
    float loose = aAlong * aAlong;
    float t = uTime;
    // Each hangs on its own current, and every one is slow to follow a turn.
    p.x += (sin(t * 0.9 + aThread.y * 20.0 - aAlong * 4.2) * 0.17 + sin(t * 0.37 + aThread.y * 9.0) * 0.12) * loose * aThread.z;
    p.z += (cos(t * 0.8 + aThread.y * 27.0 - aAlong * 3.6) * 0.17 + sin(t * 0.31 + aThread.y * 14.0) * 0.12) * loose * aThread.z;
    p -= uDrag * loose * aThread.z;
    if (aThread.w > 0.5) p.xz += vec2(cos(aThread.x), sin(aThread.x)) * sin(aAlong * 34.0 + t * 2.0 + aThread.y * 6.0) * 0.022;
    vRun = exp(-pow((fract(uBeat * 0.5 + aThread.y) * 1.35 - aAlong) * 9.0, 2.0));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const threadFragment = /* glsl */ `
  uniform float uNight;
  uniform float uArm;
  varying float vAlong;
  varying float vTint;
  varying float vRun;
  varying float vEdge;
  void main() {
    vec3 cyan = vec3(0.1, 0.9, 1.0);
    vec3 rose = vec3(1.0, 0.22, 0.75);
    vec3 violet = vec3(0.5, 0.26, 1.0);
    vec3 col = mix(mix(cyan, violet, vAlong), rose, uArm > 0.5 ? 0.75 : step(0.66, vTint) * 0.8);
    float fade = 1.0 - smoothstep(0.55, 1.0, vAlong);
    col *= mix(0.8, 0.46, uNight) * (1.0 + vRun * 3.2);
    gl_FragColor = vec4(col, (uArm > 0.5 ? mix(0.1, 0.8, vEdge * vEdge) : 0.85) * fade + vRun * 0.4 * fade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The bell, crown to rim, as a surface of revolution; `inner` is its underside. */
function bellGeometry(inner: boolean) {
  const r = inner ? 0.94 : 1;
  const profile: THREE.Vector2[] = [];
  const down: number[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const a = t * Math.PI * 0.58;
    // Fuller at the shoulder than a sphere, turning in again at the rim.
    profile.push(new THREE.Vector2(Math.pow(Math.sin(a), 0.86) * 0.5 * r, (Math.cos(a) * 0.46 + 0.02) * r));
    down.push(t);
  }
  const g = new THREE.LatheGeometry(profile, 96);
  const n = g.attributes.position.count;
  const per = profile.length;
  g.setAttribute("aDown", new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => down[i % per]), 1));
  return g;
}

/** Thin tubes (threads) or ribbons (arms) hanging from the bell, merged. */
function hanging(arms: boolean) {
  const rng = createRng(arms ? 17 : 5);
  const pos: number[] = [];
  const along: number[] = [];
  const thread: number[] = [];
  const idx: number[] = [];
  const n = arms ? 4 : THREADS;
  const sides = arms ? 7 : 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (arms ? 0.4 : 0);
    const len = arms ? 1.05 + (i % 2) * 0.2 : 1.35 + rng.next() * 1.25;
    const r = arms ? 0.1 : 0.43 + (i % 2) * 0.035;
    const phase = rng.next();
    const base = pos.length / 3;
    for (let k = 0; k <= SEGMENTS; k++) {
      const t = k / SEGMENTS;
      const wide = arms ? 0.1 * Math.sin(Math.min(1, t * 0.95 + 0.12) * Math.PI) : 0.0062 * (1 - t * 0.7);
      const cx = Math.cos(a) * r * (1 - t * (arms ? 0.3 : 0.45));
      const cz = Math.sin(a) * r * (1 - t * (arms ? 0.3 : 0.45));
      const y = (arms ? 0.12 : -0.08) - t * len;
      for (let s = 0; s < sides; s++) {
        const b = arms ? (s / (sides - 1)) * 2 - 1 : (s / sides) * Math.PI * 2;
        // A ribbon gathered at its middle, so its edges have more length than it and frill.
        const frill = arms ? Math.sin(t * 25 + b * 2.4 + i) * b * b * wide * 0.75 : 0;
        if (arms) pos.push(cx - Math.sin(a) * wide * b + Math.cos(a) * frill, y + Math.abs(b) * frill * 0.5, cz + Math.cos(a) * wide * b + Math.sin(a) * frill);
        else pos.push(cx + Math.cos(b) * wide, y, cz + Math.sin(b) * wide);
        along.push(t);
        thread.push(a, phase, len, arms ? 1 + Math.abs((s / (sides - 1)) * 2 - 1) : 0);
      }
    }
    for (let k = 0; k < SEGMENTS; k++)
      for (let s = 0; s < (arms ? sides - 1 : sides); s++) {
        const p = base + k * sides + s;
        const q = base + k * sides + ((s + 1) % sides);
        idx.push(p, q, p + sides, q, q + sides, p + sides);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 1));
  g.setAttribute("aThread", new THREE.Float32BufferAttribute(thread, 4));
  g.setIndex(idx);
  return g;
}

export class MedusaModel implements GuideBody {
  readonly root = new THREE.Group();
  readonly pose: FalconPose = restPose();
  readonly gaze = new THREE.Quaternion();
  readonly grip = new THREE.Group();
  breath = 0;

  private uniforms = {
    uTime: { value: 0 },
    uBeat: { value: 0 },
    uPower: { value: 0.2 },
    uDrag: { value: new THREE.Vector3() },
    uNight: skyUniforms.uNight,
  };
  private heart: THREE.Group = new THREE.Group();
  private lights: { color: THREE.Color; full: THREE.Color }[] = [];
  private last = new THREE.Vector3();
  private started = false;
  private junk: { dispose(): void }[] = [];
  private v = new THREE.Vector3();
  private q = new THREE.Quaternion();

  constructor() {
    const keep = <T extends { dispose(): void }>(d: T) => {
      this.junk.push(d);
      return d;
    };
    const glass = (inner: boolean) =>
      keep(
        new THREE.ShaderMaterial({
          vertexShader: bellVertex,
          fragmentShader: bellFragment,
          uniforms: { ...this.uniforms, uInner: { value: inner ? 1 : 0 } },
          transparent: true,
          // The outside is drawn last and keeps its depth, so the valley's haze is not laid over it.
          depthWrite: !inner,
          side: inner ? THREE.BackSide : THREE.FrontSide,
        }),
      );
    const strand = (arm: boolean) =>
      keep(
        new THREE.ShaderMaterial({
          vertexShader: threadVertex,
          fragmentShader: threadFragment,
          uniforms: { ...this.uniforms, uArm: { value: arm ? 1 : 0 } },
          transparent: true,
          side: THREE.DoubleSide,
        }),
      );
    const under = new THREE.Mesh(keep(bellGeometry(true)), glass(true));
    const over = new THREE.Mesh(keep(bellGeometry(false)), glass(false));
    const threads = new THREE.Mesh(keep(hanging(false)), strand(false));
    const arms = new THREE.Mesh(keep(hanging(true)), strand(true));
    under.renderOrder = 20;
    arms.renderOrder = 21;
    threads.renderOrder = 22;
    over.renderOrder = 24;

    // What can be seen through the glass: four petals of light round a warm core.
    const petal = keep(new THREE.TorusGeometry(0.08, 0.013, 10, 32, Math.PI * 1.5));
    const petalMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 0.35, 1.35), transparent: true, opacity: 0.9, depthWrite: false }));
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Mesh(petal, petalMat);
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      p.position.set(Math.cos(a) * 0.15, 0.2, Math.sin(a) * 0.15);
      // Cupped like a flower, so they show from the side as well as from below.
      p.rotation.set(0, Math.PI / 2 - a, 0);
      p.rotateX(-0.95);
      this.heart.add(p);
    }
    const core = new THREE.Mesh(keep(new THREE.SphereGeometry(0.048, 20, 16)), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.7, 0.75), transparent: true, opacity: 0.85, depthWrite: false })));
    core.position.y = 0.26;
    this.heart.add(core);
    this.heart.traverse((o) => (o.renderOrder = 23));
    for (const m of [petalMat, core.material]) this.lights.push({ color: m.color, full: m.color.clone() });

    this.grip.position.y = -0.5;
    this.root.add(under, arms, threads, this.heart, over, this.grip);
    this.root.traverse((o) => {
      o.frustumCulled = false;
      o.raycast = () => undefined;
    });
  }

  update({ dt, beat, power }: GuideMotion) {
    const u = this.uniforms;
    u.uTime.value += dt;
    u.uBeat.value = beat;
    u.uPower.value += (Math.max(0.15, power) - u.uPower.value) * Math.min(1, dt * 2);
    // The threads are left behind by however far it has just moved.
    if (!this.started) {
      this.last.copy(this.root.position);
      this.started = true;
    }
    this.q.copy(this.root.quaternion).invert();
    this.v.subVectors(this.root.position, this.last).divideScalar(Math.max(1e-3, dt * this.root.scale.x)).applyQuaternion(this.q).multiplyScalar(0.14);
    this.v.y *= 0.4;
    this.v.clampLength(0, 0.7);
    u.uDrag.value.lerp(this.v, Math.min(1, dt * 2.4));
    this.last.copy(this.root.position);
    const dim = 1 - 0.55 * u.uNight.value;
    for (const l of this.lights) l.color.copy(l.full).multiplyScalar(dim);
    const squeeze = Math.pow(Math.max(0, Math.sin((beat % 1) * Math.PI)), 2);
    this.heart.scale.set(1 - squeeze * 0.12, 1 + squeeze * 0.16, 1 - squeeze * 0.12);
    // The letter is held square to whoever it is for.
    this.v.set(0, 0, 1).applyQuaternion(this.gaze);
    this.grip.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(this.v.x, this.v.z)).premultiply(this.q);
    // In front of the arms, on the reader's side.
    this.grip.position.set(Math.sin(Math.atan2(this.v.x, this.v.z)) * 0.24, -0.62, Math.cos(Math.atan2(this.v.x, this.v.z)) * 0.24);
  }

  dispose() {
    for (const d of this.junk) d.dispose();
  }
}
