"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import {passingFlock} from "@/audio/sound";
import { createRng } from "@/lib/random";
import { floraGlobals } from "../flora/floraMaterials";
import { skyUniforms } from "../sky/skyState";
import { cone, ellipsoid, glow, merge } from "./creatureParts";

/**
 * Things in the air: songbird flocks, a soaring eagle, pteranodons and alien
 * mantas. One instanced mesh per flock; wings flap in the vertex shader, so a
 * flock costs one draw call. Each kind has its own wingbeat: small birds
 * flap in bursts and glide, eagles and pteranodons mostly soar with a slow
 * beat now and then, mantas ripple their wings in a wave from body to tip.
 */

export type FlyerKind = "songbird" | "eagle" | "pteranodon" | "manta";

interface FlyerLook {
  /** Flaps per second, in radians. */
  beat: number;
  /** Wing-tip lift at full flap, model units per unit of span. */
  amp: number;
  /** How much of the time is spent flapping (0 glides only, 1 flaps always). */
  flapping: number;
  /** Ripple from body to tip (mantas). */
  wave: number;
  glow: boolean;
  /** How far the body banks into turns. */
  bank: number;
}

const LOOK: Record<FlyerKind, FlyerLook> = {
  songbird: { beat: 9, amp: 0.75, flapping: 0.6, wave: 0, glow: false, bank: 0.35 },
  eagle: { beat: 3.2, amp: 0.4, flapping: 0.18, wave: 0, glow: false, bank: 0.45 },
  pteranodon: { beat: 2.2, amp: 0.5, flapping: 0.3, wave: 0.6, glow: false, bank: 0.5 },
  manta: { beat: 1.6, amp: 0.5, flapping: 1, wave: 2.4, glow: true, bank: 0.3 },
};

function wingCard(points: number[], color: string) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  const c = new THREE.Color(color);
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: points.length / 3 }, () => [c.r, c.g, c.b]).flat(), 3));
  g.computeVertexNormals();
  return g;
}

/** A wing as a fan of triangles from the shoulder to the outline, mirrored for s = -1. */
function wing(outline: [number, number][], s: number, color: string) {
  const pts: number[] = [];
  const root: [number, number] = [0.1, 0];
  for (let i = 0; i < outline.length - 1; i++) {
    const a = outline[i];
    const b = outline[i + 1];
    pts.push(root[0] * s, 0, root[1], a[0] * s, 0, a[1], b[0] * s, 0, b[1]);
  }
  return wingCard(pts, color);
}

export function buildFlyer(kind: FlyerKind) {
  const parts: THREE.BufferGeometry[] = [];
  if (kind === "songbird") {
    parts.push(ellipsoid([0.16, 0.14, 0.42], [0, 0, 0], "#2e2a26", { detail: [8, 6] }));
    const o: [number, number][] = [[0.1, 0.18], [1.15, -0.05], [1.3, 0.12], [0.1, -0.16]];
    for (const s of [1, -1]) parts.push(wing(o, s, "#3a3530"));
  } else if (kind === "eagle") {
    parts.push(ellipsoid([0.2, 0.18, 0.55], [0, 0, 0], "#3a2a1e", { detail: [8, 6] }));
    parts.push(ellipsoid([0.13, 0.13, 0.15], [0, 0.04, 0.55], "#f2eee4", { detail: [8, 6] }));
    parts.push(cone(0.05, 0.14, [0, 0.0, 0.72], "#e8b030", [Math.PI / 2, 0, 0], 4));
    parts.push(wingCard([0, 0, -0.45, 0.22, 0, -0.85, -0.22, 0, -0.85], "#f2eee4"));
    // Broad wings with fingered tips.
    const o: [number, number][] = [[0.1, 0.22], [0.9, 0.24], [1.6, 0.18], [2.05, 0.1], [2.2, -0.02], [2.05, -0.14], [1.5, -0.22], [0.9, -0.26], [0.1, -0.2]];
    for (const s of [1, -1]) parts.push(wing(o, s, "#3a2a1e"));
  } else if (kind === "pteranodon") {
    parts.push(ellipsoid([0.22, 0.2, 0.55], [0, 0, 0], "#c8b89a", { detail: [8, 6] }));
    parts.push(cone(0.09, 1.3, [0, 0.05, 1.0], "#d8c8a8", [Math.PI / 2, 0, 0], 5));
    parts.push(cone(0.1, 0.9, [0, 0.22, 0.05], "#a8402a", [-1.25, 0, 0], 4));
    const o: [number, number][] = [[0.1, 0.25], [1.0, 0.3], [2.2, 0.2], [3.3, 0.05], [2.4, -0.2], [1.2, -0.35], [0.1, -0.3]];
    for (const s of [1, -1]) parts.push(wing(o, s, "#8a6a50"));
  } else {
    // Manta: a flat diamond, cephalic fins, a whip tail, glowing margins.
    parts.push(ellipsoid([0.55, 0.2, 0.9], [0, 0, 0], "#241a4e", { detail: [10, 6] }));
    parts.push(glow(ellipsoid([0.08, 0.12, 0.3], [0.32, 0, 0.82], "#5ff0d8", { detail: [6, 4] }), 1));
    parts.push(glow(ellipsoid([0.08, 0.12, 0.3], [-0.32, 0, 0.82], "#5ff0d8", { detail: [6, 4] }), 1));
    parts.push(glow(cone(0.04, 2.2, [0, 0, -1.8], "#b48cff", [-Math.PI / 2, 0, 0], 4), 0.8));
    const o: [number, number][] = [[0.3, 0.7], [1.2, 0.3], [2.0, -0.15], [1.4, -0.4], [0.4, -0.7]];
    for (const s of [1, -1]) {
      parts.push(glow(wing(o, s, "#2e2266"), 0.15));
      // A glowing rim along the leading edge.
      parts.push(glow(wingCard([0.3 * s, 0.01, 0.7, 2.0 * s, 0.01, -0.15, 1.95 * s, 0.01, -0.05, 0.3 * s, 0.01, 0.7, 1.95 * s, 0.01, -0.05, 0.35 * s, 0.01, 0.58], "#7af0e0"), 1));
    }
  }
  const g = merge(parts.map((p) => (LOOK[kind].glow && !p.attributes.aGlow ? glow(p, 0) : p)));
  const p = g.attributes.position as THREE.BufferAttribute;
  const w = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) w[i] = Math.max(0, Math.abs(p.getX(i)) - 0.12);
  g.setAttribute("aWing", new THREE.BufferAttribute(w, 1));
  return g;
}

const flyerMaterials: Partial<Record<FlyerKind, THREE.MeshStandardMaterial>> = {};

/** One material per kind, shared and kept for the page's life (like creatureMaterial). */
export function flyerMaterial(kind: FlyerKind) {
  const cached = flyerMaterials[kind];
  if (cached) return cached;
  const look = LOOK[kind];
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = floraGlobals.uTime;
    shader.uniforms.uNight = skyUniforms.uNight;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform float uTime;
         attribute float aWing;
         attribute float aPhase;
         ${look.glow ? "attribute float aGlow; varying float vGlow;" : ""}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         float cycle = uTime * ${look.beat.toFixed(2)} + aPhase * 6.28 - aWing * ${look.wave.toFixed(2)};
         // Flap in bursts, then glide with the wings held a little up.
         float burst = ${look.flapping >= 1 ? "1.0" : `smoothstep(${(-0.2 - look.flapping).toFixed(2)}, ${(0.4 - look.flapping).toFixed(2)}, sin(uTime * 0.7 + aPhase * 3.0))`};
         transformed.y += sin(cycle) * aWing * ${look.amp.toFixed(2)} * burst + aWing * 0.12 * (1.0 - burst);
         ${look.glow ? "vGlow = aGlow;" : ""}`,
      );
    if (look.glow) {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uNight;\nvarying float vGlow;")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * (0.4 + 2.6 * uNight);");
    }
  };
  m.customProgramCacheKey = () => `territory-flyer-${kind}-v2`;
  flyerMaterials[kind] = m;
  return m;
}

export function Flock({
  kind,
  seed,
  center,
  radius,
  height,
  count,
  scale = 2.2,
  speed = 0.06,
  spread = 14,
}: {
  kind: FlyerKind;
  seed: number;
  center: THREE.Vector3;
  radius: number;
  height: number;
  count: number;
  scale?: number;
  /** Angular speed of the loop, radians per second. */
  speed?: number;
  /** How loose the flock is, metres. */
  spread?: number;
}) {
  const geometry = useMemo(() => buildFlyer(kind), [kind]);
  const material = useMemo(() => flyerMaterial(kind), [kind]);
  const look = LOOK[kind];
  const mesh = useMemo(() => {
    const g = geometry.clone();
    const phase = new Float32Array(count);
    const rng = createRng(seed);
    for (let i = 0; i < count; i++) phase[i] = rng.next();
    g.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
    const m = new THREE.InstancedMesh(g, material, count);
    m.frustumCulled = false;
    m.raycast = () => undefined;
    return m;
  }, [geometry, material, count, seed]);
  const offsets = useMemo(() => {
    const rng = createRng(seed * 7);
    return Array.from({ length: count }, () => new THREE.Vector3(rng.gauss() * spread, rng.gauss() * spread * 0.35, rng.gauss() * spread));
  }, [count, seed, spread]);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3(scale, scale, scale), p: new THREE.Vector3() }), [scale]);
  const avoid=useMemo(()=>new THREE.Vector3(),[])
  const escape=useMemo(()=>new THREE.Vector3(),[])
  const right=useMemo(()=>new THREE.Matrix3(),[])
  const listener=useMemo(()=>new THREE.Vector3(),[])
  useFrame(({camera},dt) => {
    const t = floraGlobals.uTime.value * speed + seed;
    for (let i = 0; i < count; i++) {
      const o = offsets[i];
      const tt = t + i * 0.002;
      const x = center.x + Math.cos(tt) * radius + Math.cos(tt * 2.3) * radius * 0.25;
      const z = center.z + Math.sin(tt) * radius * 0.7 + Math.sin(tt * 1.7) * radius * 0.2;
      const dx = -Math.sin(tt) * radius - Math.sin(tt * 2.3) * radius * 0.575;
      const dz = Math.cos(tt) * radius * 0.7 + Math.cos(tt * 1.7) * radius * 0.34;
      const y = height + Math.sin(tt * 3 + i) * 6;
      const wob = floraGlobals.uTime.value * 0.8 + i;
      tmp.p.set(x + o.x + Math.sin(wob) * 2, y + o.y, z + o.z + Math.cos(wob) * 2);
      if(kind==="songbird"){
        if(i===0){
          listener.copy(tmp.p).sub(camera.position)
          const dist=listener.length()
          if(dist<28)avoid.set(listener.x,24,listener.z).normalize().multiplyScalar(19)
          else avoid.multiplyScalar(Math.exp(-dt*0.42))
          escape.lerp(avoid,1-Math.exp(-dt*2.8))
          listener.applyMatrix3(right.getNormalMatrix(camera.matrixWorldInverse))
          passingFlock(Math.max(-1,Math.min(1,listener.x/Math.max(dist,1))),dist)
        }
        tmp.p.addScaledVector(escape,1+i*.003)
      }
      tmp.e.set(0, Math.atan2(dx, dz), -Math.sin(tt * 2) * look.bank);
      tmp.q.setFromEuler(tmp.e);
      tmp.m.compose(tmp.p, tmp.q, tmp.s);
      mesh.setMatrixAt(i, tmp.m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}
