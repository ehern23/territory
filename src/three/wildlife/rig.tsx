"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { createRng, type Rng } from "@/lib/random";
import { groundCover, terrainHeight } from "../layout";
import { floraGlobals } from "../flora/floraMaterials";
import { hoof } from "./doe";
import { creatureMaterial, glowCreatureMaterial } from "./creatureParts";

/**
 * A small rig for walking animals, from a deer to a titanosaur: a body, a
 * head on a neck joint, a tail, and legs of two segments. One gait drives it,
 * and the gait's phase advances with distance travelled, so feet never slide.
 *
 * The motion follows the classic principles (LottieFiles motion-design-skill,
 * director/disney-principles.md): the tail and neck lag the body (follow
 * through), heads look around on their own clock (secondary action), and
 * animals turn while they walk, so every path is an arc rather than a line.
 *
 * Two behaviours place the animal: a roamer lives in one glade, walking,
 * grazing and looking about; a crosser is a visitor that now and then walks
 * across the view and leaves. Visitors take turns, so the forest never has
 * a parade.
 */

export type Vec3 = [number, number, number];

/** Development-only: where each animal is, for runtime inspection and screenshots. */
export const wildlifeDebug: Record<string, THREE.Object3D> = {};
let debugSerial = 0;
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __wildlife?: unknown }).__wildlife = wildlifeDebug;
}

/** Register an animal's root object under a readable key (development only). */
export function useWildlifeDebug(name: string, ref: React.RefObject<THREE.Object3D | null>) {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" || !ref.current) return;
    const key = `${name}#${debugSerial++}`;
    wildlifeDebug[key] = ref.current;
    return () => {
      delete wildlifeDebug[key];
    };
  }, [name, ref]);
}

export interface Leg {
  /** Hip or shoulder pivot. */
  at: Vec3;
  upper: THREE.BufferGeometry;
  lower: THREE.BufferGeometry;
  /** Length of the upper segment: the knee pivot sits this far below the hip. */
  knee: number;
  /** Knee pivot relative to the hip, when it is not straight below (splayed legs). */
  kneeAt?: Vec3;
  /** Gait phase offset in radians. */
  phase: number;
  /** Which way the knee folds: +1 forward (hind hocks), -1 back. */
  fold: number;
}

export interface Rig {
  body: THREE.BufferGeometry;
  /** Head with its neck; the origin is the neck joint. */
  head?: { geometry: THREE.BufferGeometry; at: Vec3 };
  /** Separate skull joint on the close-range browsing doe. */
  face?: { geometry: THREE.BufferGeometry; at: Vec3 };
  /** Tail; the origin is the tail root. */
  tail?: { geometry: THREE.BufferGeometry; at: Vec3 };
  legs: Leg[];
}

export interface Gait {
  /** Walking speed, m/s. */
  speed: number;
  /** Metres covered per full gait cycle. */
  stride: number;
  /** Upper-leg swing, radians. */
  swing: number;
  /** Knee fold, radians. */
  bend: number;
  /** Body rise and fall per step, metres. */
  bob: number;
  /** Side-to-side roll (bipeds), radians. */
  roll?: number;
  /** Head nod per step, radians. */
  nod?: number;
  /** Tail sway, radians. */
  tail?: number;
  /** Neck pitch when grazing, radians (0: never grazes). */
  graze?: number;
  /** How far the head turns when looking about, radians. */
  look?: number;
  /** Turning rate, radians per second. */
  turn?: number;
}

export interface Species {
  id: string;
  build: () => Rig;
  gait: Gait;
  glow?: boolean;
}

/** Quadruped lateral-sequence walk: left hind, left fore, right hind, right fore. */
export const WALK = { lf: Math.PI / 2, rf: (3 * Math.PI) / 2, lh: 0, rh: Math.PI };
/** Biped: legs half a cycle apart. */
export const STRIDE = { l: 0, r: Math.PI };

export interface Pose {
  visible: boolean;
  x: number;
  z: number;
  yaw: number;
  /** Current speed, m/s (drives the gait). */
  speed: number;
  /** 0-1: how far the head is down grazing. */
  graze: number;
  gaze?: number;
}

export interface DriveContext {
  dt: number;
  camera: THREE.Camera;
  target: THREE.Vector3;
}

export type Driver = (ctx: DriveContext) => Pose;

export function lerpAngle(a: number, b: number, k: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

function angleDiff(a: number, b: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const approach = (v: number, to: number, rate: number) => (v < to ? Math.min(to, v + rate) : Math.max(to, v - rate));

/* ------------------------------------------------------------------------ */
/* Roamer: lives in one glade                                               */
/* ------------------------------------------------------------------------ */

export interface RoamOptions {
  home: THREE.Vector3;
  /** Keep this far from the glade's centre (the giant's trunk). */
  inner: number;
  outer: number;
  seed: number;
  gait: Gait;
  /** Quick bursts and short pauses (raptors, small things). */
  darting?: boolean;
  /** Chance that a pause is spent grazing rather than looking about. */
  grazeChance?: number;
}

export function roamer(o: RoamOptions): Driver {
  const rng: Rng = createRng(o.seed);
  const a0 = rng.range(0, Math.PI * 2);
  const d0 = rng.range(o.inner, o.outer);
  const s = {
    x: o.home.x + Math.cos(a0) * d0,
    z: o.home.z + Math.sin(a0) * d0,
    yaw: rng.range(-Math.PI, Math.PI),
    speed: 0,
    walking: false,
    tx: 0,
    tz: 0,
    wait: rng.range(0.5, 4),
    graze: 0,
    grazing: false,
  };
  const turn = o.gait.turn ?? 1.4;
  const pick = () => {
    for (let i = 0; i < 6; i++) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(o.inner, o.outer);
      const x = o.home.x + Math.cos(a) * d;
      const z = o.home.z + Math.sin(a) * d;
      if (groundCover(x, z).water < 0.2) {
        s.tx = x;
        s.tz = z;
        return;
      }
    }
    s.tx = o.home.x + (s.x - o.home.x) * 0.9;
    s.tz = o.home.z + (s.z - o.home.z) * 0.9;
  };
  return ({ dt }) => {
    if (s.walking) {
      const dx = s.tx - s.x;
      const dz = s.tz - s.z;
      const dist = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      const off = angleDiff(s.yaw, want);
      s.yaw += Math.sign(off) * Math.min(Math.abs(off), turn * dt * (o.darting ? 2.5 : 1));
      // Slow into sharp turns and into the stop.
      const top = o.gait.speed * (o.darting ? 0.6 + 0.4 * Math.max(0, Math.sin(floraGlobals.uTime.value * 5 + o.seed)) : 1);
      const want2 = top * Math.max(0.25, Math.cos(off)) * Math.min(1, dist / (o.gait.speed * 0.8 + 0.5));
      s.speed = approach(s.speed, want2, dt * o.gait.speed * (o.darting ? 4 : 1.2));
      s.x += Math.sin(s.yaw) * s.speed * dt;
      s.z += Math.cos(s.yaw) * s.speed * dt;
      if (dist < 0.6 + o.gait.speed * 0.25) {
        s.walking = false;
        s.grazing = rng.chance(o.grazeChance ?? 0.6);
        s.wait = o.darting ? rng.range(0.4, 2.2) : rng.range(4, 12);
      }
    } else {
      s.speed = approach(s.speed, 0, dt * o.gait.speed * 2);
      s.wait -= dt;
      if (s.wait <= 0) {
        pick();
        s.walking = true;
        s.grazing = false;
      }
    }
    s.graze = approach(s.graze, s.grazing && s.speed < 0.05 ? 1 : 0, dt * 0.9);
    return { visible: true, x: s.x, z: s.z, yaw: s.yaw, speed: s.speed, graze: s.graze };
  };
}

/* ------------------------------------------------------------------------ */
/* Crossers: visitors that take turns walking across the view              */
/* ------------------------------------------------------------------------ */

export class VisitSchedule {
  active = -1;
  next: number;
  private rng: Rng;
  constructor(
    private weights: number[],
    seed: number,
    first = 14,
  ) {
    this.rng = createRng(seed);
    this.next = first;
  }
  /** Called once per frame by the visitors' host. */
  tick(dt: number, ready: boolean) {
    if (this.active >= 0 || !ready) return;
    this.next -= dt;
    if (this.next > 0) return;
    const total = this.weights.reduce((a, b) => a + b, 0);
    let r = this.rng.range(0, total);
    this.active = this.weights.findIndex((w) => (r -= w) < 0);
    if (this.active < 0) this.active = 0;
  }
  done(rest?: [number, number]) {
    this.active = -1;
    const [a, b] = rest ?? [40, 75];
    this.next = this.rng.range(a, b);
  }
  soon(seconds: number) {
    if (this.active < 0) this.next = Math.min(this.next, seconds);
  }
}

export function crosser(index: number, schedule: VisitSchedule, gait: Gait, opts: { reach?: number; seed: number }): Driver {
  const rng = createRng(opts.seed);
  const s = {
    on: false,
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
    t: 0,
    duration: 20,
    yaw: 0,
    side: new THREE.Vector3(),
    graze: 0,
  };
  const p = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  return ({ dt, camera, target }) => {
    if (!s.on) {
      if (schedule.active !== index) return { visible: false, x: 0, z: 0, yaw: 0, speed: 0, graze: 0 };
      // Cross the view: a path across the line of sight, in front of what we look at.
      toCam.copy(camera.position).sub(target).setY(0);
      const dist = toCam.length();
      toCam.normalize();
      const side = new THREE.Vector3(-toCam.z, 0, toCam.x);
      const near = Math.min(dist * 0.35, 70) * (opts.reach ?? 1);
      const mid = target.clone().addScaledVector(toCam, near);
      if (groundCover(mid.x, mid.z).water > 0.2) {
        schedule.done([5, 8]);
        return { visible: false, x: 0, z: 0, yaw: 0, speed: 0, graze: 0 };
      }
      const span = Math.max(50, Math.min(150, dist * 0.45));
      const dir = rng.chance(0.5) ? 1 : -1;
      s.from.copy(mid).addScaledVector(side, -span * dir);
      s.to.copy(mid).addScaledVector(side, span * dir);
      s.side.set(-(s.to.z - s.from.z), 0, s.to.x - s.from.x).normalize();
      s.t = 0;
      s.duration = (span * 2) / gait.speed;
      s.on = true;
    }
    s.t += dt / s.duration;
    if (s.t >= 1) {
      s.on = false;
      schedule.done();
      return { visible: false, x: 0, z: 0, yaw: 0, speed: 0, graze: 0 };
    }
    // A gentle meander: the path bows one way and back, and the body follows it.
    p.copy(s.from).lerp(s.to, s.t).addScaledVector(s.side, Math.sin(s.t * Math.PI * 2) * 4);
    const base = Math.atan2(s.to.x - s.from.x, s.to.z - s.from.z);
    // Heading follows the path's tangent; the side offset turns it the other way.
    s.yaw = base - Math.atan2(Math.cos(s.t * Math.PI * 2) * 8 * Math.PI, s.from.distanceTo(s.to));
    // Visitors ease in and out of the walk at each end.
    const edge = Math.min(1, s.t * 12, (1 - s.t) * 12);
    return { visible: true, x: p.x, z: p.z, yaw: s.yaw, speed: gait.speed * (0.6 + 0.4 * edge), graze: 0 };
  };
}

/* ------------------------------------------------------------------------ */
/* The walker                                                                */
/* ------------------------------------------------------------------------ */

export function Walker({ species, drive, scale = 1 }: { species: Species; drive: Driver; scale?: number }) {
  const rig = useMemo(() => species.build(), [species]);
  useEffect(
    () => () => {
      rig.body.dispose();
      rig.head?.geometry.dispose();
      rig.face?.geometry.dispose();
      rig.tail?.geometry.dispose();
      for (const l of rig.legs) {
        l.upper.dispose();
        l.lower.dispose();
      }
    },
    [rig],
  );
  const mat = species.glow ? glowCreatureMaterial() : creatureMaterial();
  const controls = useThree((s) => s.controls) as unknown as { getTarget?: (v: THREE.Vector3) => THREE.Vector3 } | null;
  const root = useRef<THREE.Group>(null);
  useWildlifeDebug(species.id, root);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const face = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const legs = useRef<{ upper: THREE.Group | null; lower: THREE.Group | null }[]>(rig.legs.map(() => ({ upper: null, lower: null })));
  const st = useRef({ phase: 0, move: 0, lookT: Math.random() * 20, roll: 0 });
  const target = useMemo(() => new THREE.Vector3(), []);
  const g = species.gait;

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const r = root.current;
    if (!r) return;
    if (controls?.getTarget) controls.getTarget(target);
    const pose = drive({ dt, camera, target });
    r.visible = pose.visible;
    if (!pose.visible) return;
    const s = st.current;
    // The gait advances with distance, so feet plant rather than slide.
    s.phase += ((pose.speed * dt) / (g.stride * scale)) * Math.PI * 2;
    s.move += ((pose.speed > 0.05 ? 1 : 0) - s.move) * Math.min(1, dt * 4);
    const m = s.move;
    const y = terrainHeight(pose.x, pose.z);
    const rise = Math.abs(Math.sin(s.phase)) * g.bob * m - (rig.face ? 0.09 : 0);
    r.position.set(pose.x, y + rise * scale, pose.z);
    r.rotation.y = pose.yaw;
    if (body.current) {
      // Bipeds roll over the planted foot; everyone dips a little to graze.
      s.roll = Math.sin(s.phase) * (g.roll ?? 0) * m;
      body.current.rotation.set(pose.graze * 0.05, 0, s.roll);
    }
    rig.legs.forEach((l, i) => {
      const ref = legs.current[i];
      const a = s.phase + l.phase;
      if (rig.face && ref.upper && ref.lower) {
        const u = l.at[0] * scale, v = l.at[2] * scale;
        const cos = Math.cos(pose.yaw), sin = Math.sin(pose.yaw);
        const soil = terrainHeight(pose.x + u * cos + v * sin, pose.z + v * cos - u * sin);
        const joint = hoof(a, g.stride, m, l.at[1] + rise + (y - soil) / scale, l.knee, l.at[1] - l.knee, l.fold);
        ref.upper.rotation.x = joint.shoulder;
        ref.lower.rotation.x = joint.knee;
        return;
      }
      if (ref.upper) ref.upper.rotation.x = Math.sin(a) * g.swing * m;
      // The knee folds as the foot lifts (the back half of the swing).
      if (ref.lower) ref.lower.rotation.x = Math.max(0, -Math.cos(a)) * g.bend * m * l.fold;
    });
    if (head.current) {
      s.lookT += dt;
      // Looking about runs on its own clock, slower than the steps.
      const look = (g.look ?? 0.5) * (1 - pose.graze) * Math.sin(s.lookT * 0.45) * Math.max(0, Math.sin(s.lookT * 0.17 + 1));
      const nod = Math.sin(s.phase * 2) * (g.nod ?? 0.04) * m;
      head.current.rotation.set(pose.graze * (g.graze ?? 0) + nod - s.roll * 0.5, pose.gaze ?? look * (1 - m * 0.7), -s.roll * 0.6);
      if (face.current) face.current.rotation.x = -1.2 * pose.graze;
    }
    if (tail.current) {
      // The tail trails the body: a quarter-cycle behind, against the roll.
      tail.current.rotation.y = Math.sin(s.phase - Math.PI / 2) * (g.tail ?? 0.15) * (0.3 + 0.7 * m) + Math.sin(s.lookT * 0.8) * 0.04;
      tail.current.rotation.z = -s.roll * 0.8;
    }
  });

  return (
    <group ref={root} visible={false}>
      <group scale={scale}>
        <group ref={body}>
          <mesh geometry={rig.body} material={mat} castShadow />
          {rig.head && (
            <group ref={head} position={rig.head.at}>
              <mesh geometry={rig.head.geometry} material={mat} castShadow />
              {rig.face && (
                <group ref={face} position={rig.face.at}>
                  <mesh geometry={rig.face.geometry} material={mat} castShadow />
                </group>
              )}
            </group>
          )}
          {rig.tail && (
            <group ref={tail} position={rig.tail.at}>
              <mesh geometry={rig.tail.geometry} material={mat} castShadow />
            </group>
          )}
        </group>
        {rig.legs.map((l, i) => (
          <group
            key={i}
            position={l.at}
            ref={(gr) => {
              legs.current[i].upper = gr;
            }}
          >
            <mesh geometry={l.upper} material={mat} castShadow />
            <group
              position={l.kneeAt ?? [0, -l.knee, 0]}
              ref={(gr) => {
                legs.current[i].lower = gr;
              }}
            >
              <mesh geometry={l.lower} material={mat} castShadow />
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}

/** Hosts a set of visitors that take turns crossing the view. */
export function Visitors({ list, seed }: { list: { species: Species; weight: number; reach?: number; scale?: number }[]; seed: number }) {
  const mode = useTerritoryStore((s) => s.mode);
  const introDone = useTerritoryStore((s) => s.introDone);
  // `?visit` brings the first visitor almost at once (for demos and screenshots).
  const first = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("visit") ? 1 : 14;
  const schedule = useMemo(() => new VisitSchedule(list.map((l) => l.weight), seed, first), [list, seed, first]);
  const drivers = useMemo(
    () => list.map((l, i) => crosser(i, schedule, l.species.gait, { reach: l.reach, seed: seed * 17 + i })),
    [list, schedule, seed],
  );
  // A new scene invites a visit soon after.
  useEffect(() => {
    schedule.soon(mode === "account" ? 9 : 18);
  }, [mode, schedule]);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const w = window as unknown as { __visits?: VisitSchedule[] };
    (w.__visits ??= []).push(schedule);
    return () => {
      w.__visits = w.__visits?.filter((v) => v !== schedule);
    };
  }, [schedule]);
  useFrame((_, dt) => schedule.tick(Math.min(dt, 0.05), introDone));
  return (
    <>
      {list.map((l, i) => (
        <Walker key={l.species.id} species={l.species} drive={drivers[i]} scale={l.scale} />
      ))}
    </>
  );
}
