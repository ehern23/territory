import * as THREE from "three";
import { fbm } from "../layout";
import { HABITS, type GuideBody, type GuideMotion } from "./body";
import { restPose, type FalconPose } from "./pose";

/**
 * Quetzalcoatlus, the messenger of the Cretaceous: ten and a half metres
 * across the wings and as tall as a giraffe. One unit is one metre.
 *
 * Each wing is a skin stretched from a single enormous finger to the ankle,
 * so it is drawn as one surface laid afresh every frame between the bones and
 * the leg. On the ground the finger folds up past the elbow and the animal
 * stands on its knuckles, as its trackways show it did. It wears the same
 * white, and the same gold band, as the falcon it stands in for.
 */

const STAND = HABITS.quetzal.stand;
const SHOULDER = new THREE.Vector3(0.24, 0.12, 0.5);
const HIP = new THREE.Vector3(0.16, -0.08, -0.5);
const NECK = new THREE.Vector3(0, 0.14, 0.7);
/** Upper arm, forearm, hand, and the two long joints of the wing finger. */
const BONES = [0.7, 0.95, 0.95, 1.45, 1.3] as const;
const OPEN = [-0.12, 0.34, 0.12, -0.28, -0.56] as const;
const SPAN = 28;
const CHORD = 7;
const NECK_RINGS = 18;
const NECK_SIDES = 12;

const IVORY = new THREE.Color("#f1ebdd");
const CREAM = new THREE.Color("#d9cdb6");
const SLATE = new THREE.Color("#3d3b40");
const RUSSET = new THREE.Color("#b4532e");
const GOLD = new THREE.Color("#e0a646");
const HORN = new THREE.Color("#d8b277");

const { lerp, smoothstep, clamp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);

type Vec = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A body of elliptical rings along +Z: [z, y, half-width, half-height]. */
function loft(rings: [number, number, number, number][], sides: number, color: (z: number, up: number) => THREE.Color) {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const curve = new THREE.CatmullRomCurve3(rings.map(([z, y]) => V(0, y, z)));
  const rx = rings.map((r) => r[2]);
  const ry = rings.map((r) => r[3]);
  const at = (a: number[], t: number) => {
    const f = t * (a.length - 1);
    const i = Math.min(a.length - 2, Math.floor(f));
    const k = f - i;
    return lerp(a[i], a[i + 1], k * k * (3 - 2 * k));
  };
  const steps = rings.length * 5;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = curve.getPoint(t);
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      pos.push(Math.sin(a) * at(rx, t), c.y + Math.cos(a) * at(ry, t), c.z);
      const k = color(c.z, Math.cos(a));
      col.push(k.r, k.g, k.b);
    }
  }
  const w = sides + 1;
  for (let i = 0; i < steps; i++) for (let s = 0; s < sides; s++) idx.push(i * w + s, (i + 1) * w + s, i * w + s + 1, i * w + s + 1, (i + 1) * w + s, (i + 1) * w + s + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** One unit long up +Y, half a unit across at its thickest, tapering to both ends. */
function boneGeometry(color: THREE.Color) {
  const g = new THREE.CylinderGeometry(0.4, 0.5, 1, 12, 4);
  g.translate(0, 0.5, 0);
  const n = g.attributes.position.count;
  g.setAttribute("color", new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [color.r, color.g, color.b][i % 3]), 3));
  return g;
}

function crestGeometry() {
  // A tall blade over the skull, russet running up into gold.
  const s = new THREE.Shape();
  s.moveTo(0.62, 0.04);
  s.quadraticCurveTo(0.3, 0.2, 0.06, 0.52);
  s.quadraticCurveTo(-0.16, 0.78, -0.56, 0.86);
  s.quadraticCurveTo(-0.4, 0.5, -0.3, 0.1);
  s.lineTo(-0.12, -0.02);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.016, bevelSegments: 2, curveSegments: 14 });
  // Drawn in (forward, up): stand it in the plane of the body.
  g.translate(0, 0, -0.01);
  g.rotateY(-Math.PI / 2);
  const p = g.attributes.position;
  const c = new THREE.Color();
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = clamp(p.getY(i) / 0.85 + fbm(p.getZ(i) * 5, p.getY(i) * 5, 2) * 0.3 - 0.15, 0, 1);
    c.copy(RUSSET).lerp(GOLD, t * t).lerp(SLATE, smoothstep(t, 0.86, 1) * 0.5);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

interface Wing {
  side: 1 | -1;
  /** Shoulder, elbow, wrist, knuckle, finger joint, tip. */
  joints: Vec[];
}

export class QuetzalModel implements GuideBody {
  readonly root = new THREE.Group();
  readonly pose: FalconPose = restPose();
  readonly gaze = new THREE.Quaternion();
  readonly grip = new THREE.Group();
  breath = 0;

  private head = new THREE.Group();
  private jaw: THREE.Mesh;
  private torso: THREE.Mesh;
  private neck: THREE.BufferGeometry;
  private skin: THREE.BufferGeometry;
  private wings: Wing[] = [1, -1].map((side) => ({ side: side as 1 | -1, joints: Array.from({ length: 6 }, () => V()) }));
  private bones: THREE.Mesh[] = [];
  private legs: { side: number; thigh: THREE.Mesh; shin: THREE.Mesh; foot: THREE.Mesh }[] = [];
  private droop = 0;
  private lag = 0;
  private junk: { dispose(): void }[] = [];
  private t = {
    qi: new THREE.Quaternion(),
    level: new THREE.Quaternion(),
    q: new THREE.Quaternion(),
    a: V(),
    b: V(),
    c: V(),
    d: V(),
    head: V(),
    m: new THREE.Matrix4(),
    ankles: [V(), V()],
    curve: new THREE.CubicBezierCurve3(V(), V(), V(), V()),
  };

  constructor() {
    const keep = <T extends { dispose(): void }>(d: T) => {
      this.junk.push(d);
      return d;
    };
    const fuzz = keep(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.88, sheen: 0.7, sheenRoughness: 0.6, sheenColor: new THREE.Color("#fff6e4"), envMapIntensity: 0.8 }));
    const horn = keep(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 }));
    const membrane = keep(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, sheen: 0.4, sheenColor: new THREE.Color("#ffe9c8"), emissive: new THREE.Color("#5a3a20"), emissiveIntensity: 0.07 }));
    const eye = keep(new THREE.MeshPhysicalMaterial({ color: "#1a0f06", roughness: 0.08, clearcoat: 1, envMapIntensity: 1.6 }));
    const gold = keep(new THREE.MeshStandardMaterial({ color: "#e2b95c", metalness: 1, roughness: 0.22, envMapIntensity: 1.5 }));
    const mix = new THREE.Color();

    this.torso = new THREE.Mesh(
      keep(
        loft(
          [
            [-0.98, 0.05, 0.02, 0.02],
            [-0.8, 0.04, 0.1, 0.09],
            [-0.45, 0, 0.24, 0.23],
            [0, -0.02, 0.31, 0.34],
            [0.42, 0.02, 0.32, 0.37],
            [0.7, 0.1, 0.2, 0.24],
            [0.9, 0.16, 0.12, 0.14],
          ],
          20,
          (z, up) => mix.copy(CREAM).lerp(IVORY, smoothstep(up, -0.7, 0.4)).multiplyScalar(0.94 + fbm(z * 7, up * 3, 2) * 0.12),
        ),
      ),
      fuzz,
    );
    this.root.add(this.torso);

    // The neck is redrawn each frame along a curve from the shoulders to the skull.
    this.neck = keep(new THREE.BufferGeometry());
    const ring = NECK_SIDES + 1;
    const count = (NECK_RINGS + 1) * ring;
    this.neck.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.neck.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const ncol = new Float32Array(count * 3);
    for (let i = 0; i <= NECK_RINGS; i++)
      for (let s = 0; s < ring; s++) {
        const up = Math.cos((s / NECK_SIDES) * Math.PI * 2);
        mix.copy(CREAM).lerp(IVORY, smoothstep(up, -0.6, 0.3)).lerp(RUSSET, smoothstep(i / NECK_RINGS, 0.82, 1) * 0.22 * smoothstep(up, 0, 0.8));
        ncol.set([mix.r, mix.g, mix.b], (i * ring + s) * 3);
      }
    this.neck.setAttribute("color", new THREE.BufferAttribute(ncol, 3));
    const nidx: number[] = [];
    for (let i = 0; i < NECK_RINGS; i++) for (let s = 0; s < NECK_SIDES; s++) nidx.push(i * ring + s, (i + 1) * ring + s, i * ring + s + 1, i * ring + s + 1, (i + 1) * ring + s, (i + 1) * ring + s + 1);
    this.neck.setIndex(nidx);
    this.root.add(new THREE.Mesh(this.neck, fuzz));

    // The skull: a long toothless bill, a tall crest and a small dark eye.
    const bill = (z: number, up: number) => mix.copy(IVORY).lerp(HORN, smoothstep(z, 0.18, 0.55)).lerp(SLATE, smoothstep(z, 1.35, 2.0) * 0.85).multiplyScalar(0.94 + up * 0.06);
    const upper = keep(
      loft(
        [
          [-0.3, 0, 0.07, 0.08],
          [-0.1, 0.02, 0.125, 0.155],
          [0.15, 0.02, 0.12, 0.15],
          [0.5, 0, 0.075, 0.1],
          [1.1, -0.01, 0.045, 0.062],
          [1.7, -0.025, 0.024, 0.034],
          [2.12, -0.04, 0.005, 0.006],
        ],
        14,
        bill,
      ),
    );
    const lower = keep(
      loft(
        [
          [0, -0.04, 0.09, 0.05],
          [0.4, -0.06, 0.06, 0.04],
          [1.0, -0.05, 0.034, 0.028],
          [1.6, -0.045, 0.016, 0.016],
          [1.98, -0.045, 0.004, 0.005],
        ],
        10,
        bill,
      ),
    );
    this.jaw = new THREE.Mesh(lower, horn);
    this.jaw.position.set(0, -0.03, 0.04);
    this.head.add(new THREE.Mesh(upper, horn), this.jaw, new THREE.Mesh(keep(crestGeometry()), horn));
    const ball = keep(new THREE.SphereGeometry(0.036, 14, 12));
    const socket = keep(new THREE.TorusGeometry(0.042, 0.012, 8, 20));
    for (const side of [1, -1]) {
      const e = new THREE.Mesh(ball, eye);
      e.position.set(0.112 * side, 0.07, 0.12);
      const rim = new THREE.Mesh(socket, gold);
      rim.position.set(0.12 * side, 0.07, 0.12);
      rim.rotation.y = Math.PI / 2;
      this.head.add(e, rim);
    }
    this.grip.position.set(0, -0.36, 1.32);
    this.grip.scale.setScalar(2.5);
    this.grip.rotation.y = Math.PI / 2;
    this.head.add(this.grip);
    this.root.add(this.head);

    // The wing skin, both sides in one surface.
    this.skin = keep(new THREE.BufferGeometry());
    const per = (SPAN + 1) * (CHORD + 1);
    this.skin.setAttribute("position", new THREE.BufferAttribute(new Float32Array(per * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const scol = new Float32Array(per * 2 * 3);
    const sidx: number[] = [];
    for (let w = 0; w < 2; w++) {
      for (let i = 0; i <= SPAN; i++)
        for (let j = 0; j <= CHORD; j++) {
          const s = i / SPAN;
          const c = j / CHORD;
          // White by the body, smoke toward the tips and the trailing edge, with the faint struts that stiffened it.
          const strut = 0.94 + 0.06 * Math.sin((s * 46 + c * 9) * 1.7);
          mix.copy(IVORY).lerp(CREAM, smoothstep(c, 0.1, 0.8) * 0.8).lerp(SLATE, clamp(smoothstep(s, 0.5, 0.98) * 0.85 + smoothstep(c, 0.82, 1) * 0.3, 0, 0.9)).multiplyScalar(strut);
          scol.set([mix.r, mix.g, mix.b], (w * per + i * (CHORD + 1) + j) * 3);
        }
      for (let i = 0; i < SPAN; i++)
        for (let j = 0; j < CHORD; j++) {
          const a = w * per + i * (CHORD + 1) + j;
          const b = a + CHORD + 1;
          if (w === 0) sidx.push(a, a + 1, b, b, a + 1, b + 1);
          else sidx.push(a, b, a + 1, b, b + 1, a + 1);
        }
    }
    this.skin.setAttribute("color", new THREE.BufferAttribute(scol, 3));
    this.skin.setIndex(sidx);
    this.root.add(new THREE.Mesh(this.skin, membrane));

    const pale = keep(boneGeometry(IVORY));
    const dark = keep(boneGeometry(new THREE.Color("#6b6560")));
    for (const { side } of this.wings)
      for (let b = 0; b < 5; b++) {
        const m = new THREE.Mesh(b < 3 ? pale : dark, fuzz);
        m.userData = { side, b };
        this.bones.push(m);
        this.root.add(m);
      }
    const foot = keep(new THREE.SphereGeometry(1, 12, 8));
    foot.scale(0.085, 0.035, 0.2);
    foot.translate(0, 0.03, 0.08);
    foot.setAttribute("color", new THREE.BufferAttribute(new Float32Array(foot.attributes.position.count * 3).fill(0.32), 3));
    const band = keep(new THREE.TorusGeometry(0.062, 0.018, 10, 28));
    band.rotateX(Math.PI / 2);
    for (const side of [1, -1]) {
      const leg = { side, thigh: new THREE.Mesh(pale, fuzz), shin: new THREE.Mesh(pale, fuzz), foot: new THREE.Mesh(foot, horn) };
      if (side < 0) {
        const g = new THREE.Mesh(band, gold);
        g.position.y = 0.2;
        leg.foot.add(g);
      }
      this.legs.push(leg);
      this.root.add(leg.thigh, leg.shin, leg.foot);
    }
    this.root.traverse((o) => {
      o.frustumCulled = false;
      o.raycast = () => undefined;
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }

  /** Lay a bone between two joints. */
  private strut(m: THREE.Mesh, a: Vec, b: Vec, thick: number) {
    const { d } = this.t;
    d.subVectors(b, a);
    const len = Math.max(1e-4, d.length());
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(UP, d.divideScalar(len));
    m.scale.set(thick, len, thick);
  }

  update({ dt, speed }: GuideMotion) {
    const p = this.pose;
    const t = this.t;
    t.qi.copy(this.root.quaternion).invert();
    // A frame that turns with the animal but stays level: what "down" and "in front" mean to its feet.
    t.a.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    t.level.setFromAxisAngle(UP, Math.atan2(t.a.x, t.a.z)).premultiply(t.qi);
    const level = (x: number, y: number, z: number, out: Vec) => out.set(x, y, z).applyQuaternion(t.level);
    // Standing is all four feet on the ground; landing, the hands are still wings.
    const down = p.stand * smoothstep(p.fold, 0.35, 0.95);
    const breath = 1 + this.breath * 0.012;
    this.torso.scale.set(breath, breath, 1);

    // Wings.
    const fold = Math.min(p.fold, 0.5) * (1 - down);
    const rolls = [p.flap, p.flap * 0.95 + p.hand * 0.25, p.flap * 0.86 + p.hand * 0.6, p.flap * 0.76 + p.hand, p.flap * 0.7 + p.hand * 1.3];
    const draw = [-0.9, 1.0, 0.5, -1.9, -2.2];
    const sweep = [-0.5, 0.1, -0.1, -0.7, -0.9];
    for (const w of this.wings) {
      const j = w.joints;
      j[0].copy(SHOULDER);
      for (let b = 0; b < 5; b++) {
        const a = OPEN[b] + draw[b] * fold + sweep[b] * p.sweep;
        const r = rolls[b];
        const pitch = p.twist * (0.2 + b * 0.12);
        j[b + 1].copy(j[b]).add(t.a.set(Math.cos(a) * Math.cos(r), Math.cos(a) * Math.sin(r) + Math.sin(a) * pitch, Math.sin(a)).multiplyScalar(BONES[b]));
      }
      if (down > 0.001) {
        const ground = [
          t.a.copy(SHOULDER).add(level(0.2, -0.46, -0.42, t.b)).clone(),
          V(),
          level(0.56, -STAND, 0.92, V()),
          V(),
          V(),
        ];
        ground[1].copy(ground[0]).lerp(ground[2], 0.5).add(level(0.04, 0.05, 0.16, t.b));
        // The long finger folds up behind the arm and stands clear of the back.
        ground[3].copy(ground[2]).add(level(0.1, 1.36, -0.5, t.b));
        ground[4].copy(ground[3]).add(level(-0.04, 1.02, -0.8, t.b));
        for (let b = 0; b < 5; b++) j[b + 1].lerp(ground[b], down);
      }
      if (w.side < 0) for (const q of j) q.x = -q.x;
    }
    for (const m of this.bones) {
      const { side, b } = m.userData as { side: number; b: number };
      const j = this.wings[side > 0 ? 0 : 1].joints;
      this.strut(m, j[b], j[b + 1], [0.2, 0.14, 0.11, 0.085, 0.055][b]);
    }

    // Legs: under it on the ground, trailed behind in the air, thrown forward to land.
    this.legs.forEach((leg, i) => {
      const hip = t.a.copy(HIP);
      hip.x *= leg.side;
      const ankle = t.ankles[i].set(0.26 * leg.side, -0.04, -1.85);
      const flightKnee = t.c.set(0.22 * leg.side, -0.05, -1.12);
      const stood = level(0.3 * leg.side, -STAND, -0.62, t.b);
      stood.lerp(t.d.set(0.4 * leg.side, -1.45, 0.35), p.reach * (1 - down));
      ankle.lerp(stood, p.stand);
      const knee = t.head.copy(hip).lerp(ankle, 0.48).add(level(0.1 * leg.side, 0.06, 0.34, t.d));
      flightKnee.lerp(knee, p.stand);
      this.strut(leg.thigh, hip, flightKnee, 0.17);
      this.strut(leg.shin, flightKnee, ankle, 0.1);
      leg.foot.position.copy(ankle);
      leg.foot.quaternion.setFromAxisAngle(t.d.set(1, 0, 0), 1.35).slerp(t.level, p.stand);
    });

    // The skin, from the finger to the ankle, filling with air on the downbeat.
    this.lag += (p.load - this.lag) * Math.min(1, dt * 9);
    const pos = this.skin.attributes.position as THREE.BufferAttribute;
    const per = (SPAN + 1) * (CHORD + 1);
    const total = BONES.reduce((a, b) => a + b, 0);
    this.wings.forEach((w, wi) => {
      const j = w.joints;
      const root = t.c.copy(t.ankles[wi]).lerp(t.b.set(HIP.x * w.side, HIP.y, HIP.z), 0.42);
      const tip = j[5];
      const ctrl = t.d.copy(root).lerp(tip, 0.4);
      ctrl.z += 0.62 * (1 - down);
      for (let i = 0; i <= SPAN; i++) {
        const s = i / SPAN;
        // Along the bones.
        let along = s * total;
        let b = 0;
        while (b < 4 && along > BONES[b]) along -= BONES[b++];
        const lead = t.a.copy(j[b]).lerp(j[b + 1], Math.min(1, along / BONES[b]));
        // Along the trailing edge.
        const q = 1 - s;
        const tx = q * q * root.x + 2 * q * s * ctrl.x + s * s * tip.x;
        const ty = q * q * root.y + 2 * q * s * ctrl.y + s * s * tip.y;
        const tz = q * q * root.z + 2 * q * s * ctrl.z + s * s * tip.z;
        for (let c = 0; c <= CHORD; c++) {
          const k = c / CHORD;
          // Closed, the skin gathers against the finger instead of hanging open.
          const reach = k * lerp(1, 0.34 + 0.5 * (1 - s), down);
          const belly = Math.sin(k * Math.PI) * Math.sin(Math.min(1, s * 1.15) * Math.PI) * (0.1 + 0.2 * this.lag) * (1 - down);
          const flutter = k * k * s * 0.03 * Math.sin(this.breath * 2 + s * 9) * Math.min(1, speed * 0.2);
          pos.setXYZ(wi * per + i * (CHORD + 1) + c, lead.x + (tx - lead.x) * reach, lead.y + (ty - lead.y) * reach + belly + flutter, lead.z + (tz - lead.z) * reach);
        }
      }
    });
    pos.needsUpdate = true;
    this.skin.computeVertexNormals();

    // The head keeps level, within what that long neck allows.
    t.q.copy(t.qi).multiply(this.gaze);
    if (t.q.w < 0) t.q.set(-t.q.x, -t.q.y, -t.q.z, -t.q.w);
    const angle = 2 * Math.acos(Math.min(1, t.q.w));
    if (angle > 2.2) t.q.slerp(new THREE.Quaternion(), 1 - 2.2 / angle);
    const sink = smoothstep(-t.a.set(0, 0, 1).applyQuaternion(this.gaze).y, 0.5, 0.66) * p.stand;
    this.droop += (sink - this.droop) * Math.min(1, dt * 1.2);
    const head = t.head.set(0, 0.42, 2.75);
    const stood = level(0, 1.95, 1.0, t.b).lerp(level(0.5, -0.35, 1.75, t.c), this.droop).add(NECK);
    head.lerp(stood, p.stand);
    this.head.position.copy(head);
    this.head.quaternion.copy(t.q);
    this.jaw.rotation.x = 0.035 + p.reach * 0.22;
    // Out of the shoulders along the body, into the skull from below and behind.
    const { curve } = t;
    curve.v0.copy(NECK);
    curve.v1.copy(NECK).add(t.a.set(0, 0.16, 0.85).lerp(level(0, 0.5, 0.75, t.c), p.stand));
    curve.v2.copy(head).sub(t.a.set(0, 0.02, 0.9).lerp(level(0, 1.0 - this.droop * 0.7, 0.12 + this.droop * 0.5, t.c), p.stand));
    curve.v3.copy(head).add(t.a.set(0, 0, -0.12).applyQuaternion(t.q));
    const np = this.neck.attributes.position as THREE.BufferAttribute;
    const nn = this.neck.attributes.normal as THREE.BufferAttribute;
    const tangent = t.c;
    const side = t.d;
    for (let i = 0; i <= NECK_RINGS; i++) {
      const k = i / NECK_RINGS;
      curve.getPoint(k, t.a);
      curve.getTangent(k, tangent);
      side.set(1, 0, 0).addScaledVector(tangent, -tangent.x).normalize();
      const up = t.b.crossVectors(tangent, side);
      const r = lerp(0.185, 0.088, smoothstep(k, 0, 0.55)) + 0.012 * smoothstep(k, 0.85, 1);
      for (let s = 0; s <= NECK_SIDES; s++) {
        const a = (s / NECK_SIDES) * Math.PI * 2;
        const sx = Math.sin(a);
        const cx = Math.cos(a);
        const n = i * (NECK_SIDES + 1) + s;
        const nx = side.x * sx + up.x * cx;
        const ny = side.y * sx + up.y * cx;
        const nz = side.z * sx + up.z * cx;
        np.setXYZ(n, t.a.x + nx * r, t.a.y + ny * r * 1.16, t.a.z + nz * r);
        nn.setXYZ(n, nx, ny, nz);
      }
    }
    np.needsUpdate = true;
    nn.needsUpdate = true;
  }

  dispose() {
    for (const d of this.junk) d.dispose();
  }
}
