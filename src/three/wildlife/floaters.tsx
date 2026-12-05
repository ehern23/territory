"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { createRng } from "@/lib/random";
import { terrainHeight } from "../layout";
import { floraGlobals } from "../flora/floraMaterials";
import { skyUniforms } from "../sky/skyState";
import { ellipsoid, limb, merge } from "./creatureParts";

/**
 * The alien forest's air is a sea: jellyfish drift between the giants and
 * octopi swim slowly through the glades, arms trailing. Both are instanced
 * meshes whose bells, tentacles and arms move in the vertex shader, so a
 * whole swarm is one draw call.
 *
 * Each body has its own clock (LottieFiles motion-design-skill,
 * patterns/ambient-continuous.md: layered floats with different periods
 * never fall into step). A jellyfish pulses, rises on the pulse and sinks
 * between; the tentacles lag the bell. An octopus jets: its arms draw in,
 * it surges forward, and the arms spread and trail as it glides.
 */

export interface FloaterHome {
  x: number;
  z: number;
  inner: number;
  outer: number;
}

// Per vertex: aFlex 0 at the body, 1 at a tentacle tip. aArm: arm angle.
export function jellyGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const bell = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  bell.scale(1, 0.75, 1);
  parts.push(prep(bell, "#9fe8ff", 0, 0, 0.55));
  parts.push(prep(new THREE.SphereGeometry(0.42, 10, 8).translate(0, 0.18, 0), "#ffb8f0", 0, 0, 1));
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 0.62 + (i % 2) * 0.18;
    const len = 2.6 + (i % 3) * 0.9;
    const g = limb(new THREE.Vector3(Math.cos(a) * r, 0.1, Math.sin(a) * r), new THREE.Vector3(Math.cos(a) * r * 0.7, -len, Math.sin(a) * r * 0.7), 0.05, 0.015, "#c8a0ff", 4);
    parts.push(flexAlong(g, 0.1, -len, a, 0.85));
  }
  // Frilly oral arms in the middle.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const g = ellipsoid([0.12, 0.9, 0.05], [Math.cos(a) * 0.18, -0.9, Math.sin(a) * 0.18], "#ff9ae0", { rot: [0, a, 0] });
    parts.push(flexAlong(g, 0, -1.8, a, 1));
  }
  return merge(parts);
}

export function octopusGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const mantle = ellipsoid([0.95, 1.25, 1.0], [0, 1.1, -0.15], "#c04a8a", { under: "#ff9ac8" });
  parts.push(flexAlong(mantle, 2.4, 0, 0, 0.15, 0.35));
  for (const s of [-1, 1]) parts.push(flexAlong(ellipsoid([0.2, 0.2, 0.2], [s * 0.55, 0.3, 0.6], "#fff2a0"), 0, -1, 0, 1, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const len = 3.4;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const r = 0.45 + t * 1.6;
      pts.push(new THREE.Vector3(Math.cos(a) * r, -t * len, Math.sin(a) * r));
    }
    for (let k = 0; k < 6; k++) {
      const g = limb(pts[k], pts[k + 1], 0.24 * (1 - k / 6) + 0.04, 0.24 * (1 - (k + 1) / 6) + 0.03, k % 2 ? "#b0407c" : "#c04a8a", 6);
      parts.push(flexAlong(g, 0, -len, a, 0.15, 1));
    }
  }
  return merge(parts);
}

function prep(g: THREE.BufferGeometry, color: string, flex: number, arm: number, glowAmt: number) {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute("uv");
  const p = out.attributes.position as THREE.BufferAttribute;
  const c = new THREE.Color(color);
  out.setAttribute("color", new THREE.BufferAttribute(new Float32Array(Array.from({ length: p.count }, () => [c.r, c.g, c.b]).flat()), 3));
  out.setAttribute("aFlex", new THREE.BufferAttribute(new Float32Array(p.count).fill(flex), 1));
  out.setAttribute("aArm", new THREE.BufferAttribute(new Float32Array(p.count).fill(arm), 1));
  out.setAttribute("aGlow", new THREE.BufferAttribute(new Float32Array(p.count).fill(glowAmt), 1));
  return out;
}

/** aFlex runs from 0 at y = top to 1 at y = bottom. */
function flexAlong(g: THREE.BufferGeometry, top: number, bottom: number, arm: number, glowAmt: number, flexScale = 1) {
  const p = g.attributes.position as THREE.BufferAttribute;
  const flex = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) flex[i] = THREE.MathUtils.clamp((top - p.getY(i)) / Math.max(0.001, top - bottom), 0, 1) * flexScale;
  g.setAttribute("aFlex", new THREE.BufferAttribute(flex, 1));
  g.setAttribute("aArm", new THREE.BufferAttribute(new Float32Array(p.count).fill(arm), 1));
  g.setAttribute("aGlow", new THREE.BufferAttribute(new Float32Array(p.count).fill(glowAmt), 1));
  return g;
}

const floaterMaterials: Partial<Record<"jelly" | "octopus", THREE.MeshStandardMaterial>> = {};

/** One material per kind, shared and kept for the page's life (like creatureMaterial). */
export function floaterMaterial(kind: "jelly" | "octopus") {
  const cached = floaterMaterials[kind];
  if (cached) return cached;
  const jelly = kind === "jelly";
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: jelly ? 0.25 : 0.5,
    metalness: 0,
    transparent: jelly,
    opacity: jelly ? 0.72 : 1,
    depthWrite: !jelly,
    side: jelly ? THREE.DoubleSide : THREE.FrontSide,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = floraGlobals.uTime;
    shader.uniforms.uNight = skyUniforms.uNight;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform float uTime;
         attribute float aFlex;
         attribute float aArm;
         attribute float aGlow;
         attribute float aPhase;
         varying float vGlow;
         varying float vPulse;`,
      )
      .replace(
        "#include <begin_vertex>",
        jelly
          ? `#include <begin_vertex>
             float ph = uTime * 1.35 + aPhase * 6.2832;
             float pulse = pow(max(0.0, sin(ph)), 2.0);
             // The bell squeezes in and stretches as it pulses.
             float bellMask = 1.0 - step(0.001, aFlex);
             transformed.xz *= 1.0 - pulse * 0.16 * bellMask;
             transformed.y *= 1.0 + pulse * 0.12 * bellMask;
             // Tentacles lag the bell: a wave runs down them, stronger toward the tips.
             float lag = ph - aFlex * 2.4;
             float sway = aFlex * aFlex;
             transformed.x += (sin(lag) * 0.35 + sin(uTime * 0.6 + aArm * 2.0 + aPhase * 9.0) * 0.45) * sway;
             transformed.z += (cos(lag * 0.8 + aArm) * 0.35) * sway;
             transformed.xz *= 1.0 - pulse * 0.2 * aFlex;
             vGlow = aGlow;
             vPulse = pulse;`
          : `#include <begin_vertex>
             float ph = uTime * 0.55 + aPhase * 6.2832;
             // A jet every cycle: arms draw in, then spread and trail.
             float jet = pow(max(0.0, sin(ph)), 3.0);
             float spread = 1.0 - jet * 0.45 * aFlex;
             transformed.xz *= mix(1.0, spread, step(0.001, aFlex));
             transformed.z -= aFlex * aFlex * (1.2 + jet * 1.4);
             float curl = sin(uTime * 1.3 + aArm * 3.0 + aPhase * 7.0 - aFlex * 3.5) * aFlex * aFlex;
             transformed.x += curl * cos(aArm + 1.57) * 0.8;
             transformed.z += curl * sin(aArm + 1.57) * 0.8;
             transformed.y += sin(uTime * 2.1 + aArm * 2.0) * 0.12 * aFlex;
             // The mantle breathes.
             transformed *= 1.0 + (1.0 - aFlex) * sin(uTime * 1.6 + aPhase * 5.0) * 0.03;
             vGlow = aGlow;
             vPulse = jet;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uNight;\nvarying float vGlow;\nvarying float vPulse;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
         totalEmissiveRadiance += diffuseColor.rgb * vGlow * (0.3 + 2.4 * uNight) * (0.7 + 0.6 * vPulse);`,
      );
  };
  m.customProgramCacheKey = () => `territory-floater-${kind}-v1`;
  floaterMaterials[kind] = m;
  return m;
}

function useSwarm(kind: "jelly" | "octopus", homes: FloaterHome[], perHome: number, seed: number, palette: string[]) {
  const geometry = useMemo(() => (kind === "jelly" ? jellyGeometry() : octopusGeometry()), [kind]);
  const material = useMemo(() => floaterMaterial(kind), [kind]);
  const count = homes.length * perHome;
  const layout = useMemo(() => {
    const rng = createRng(seed);
    return Array.from({ length: count }, (_, i) => {
      const h = homes[Math.floor(i / perHome)];
      return {
        h,
        r: rng.range(h.inner, h.outer),
        a: rng.range(0, Math.PI * 2),
        // Different periods so no two drift in step.
        w: (rng.chance(0.5) ? 1 : -1) * rng.range(0.012, 0.03) * (kind === "octopus" ? 1.4 : 1),
        height: kind === "jelly" ? rng.range(5, 26) : rng.range(8, 20),
        bob: rng.range(0.6, 1.6),
        scale: kind === "jelly" ? rng.range(0.7, 1.5) : rng.range(0.9, 1.3),
        phase: rng.next(),
        color: new THREE.Color(rng.pick(palette)),
      };
    });
  }, [homes, perHome, seed, count, kind, palette]);
  const mesh = useMemo(() => {
    const g = geometry.clone();
    g.setAttribute("aPhase", new THREE.InstancedBufferAttribute(new Float32Array(layout.map((l) => l.phase)), 1));
    const m = new THREE.InstancedMesh(g, material, Math.max(1, count));
    m.count = count;
    layout.forEach((l, i) => m.setColorAt(i, l.color));
    m.frustumCulled = false;
    m.raycast = () => undefined;
    m.castShadow = kind === "octopus";
    return m;
  }, [geometry, material, layout, count, kind]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.dispose();
    },
    [mesh],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return { mesh, layout };
}

const JELLY_PALETTE = ["#ffffff", "#c8f4ff", "#ffd0f6", "#d8c8ff", "#c0ffe8"];
const OCTO_PALETTE = ["#ffffff", "#ffd8b0", "#d0c0ff", "#b0f0ff"];

export function Jellyfish({ homes, perHome, seed = 5 }: { homes: FloaterHome[]; perHome: number; seed?: number }) {
  const { mesh, layout } = useSwarm("jelly", homes, perHome, seed, JELLY_PALETTE);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3(), p: new THREE.Vector3() }), []);
  useFrame(() => {
    const t = floraGlobals.uTime.value;
    layout.forEach((l, i) => {
      const a = l.a + t * l.w;
      const x = l.h.x + Math.cos(a) * l.r;
      const z = l.h.z + Math.sin(a) * l.r;
      // Rise on each pulse, sink slowly between: matches the shader's pulse.
      const ph = t * 1.35 + l.phase * Math.PI * 2;
      const rise = (ph - Math.cos(ph) * 0.6) * 0.05;
      const y = terrainHeight(x, z) + l.height + Math.sin(rise + l.phase * 9) * 3 * l.bob + Math.sin(t * 0.21 + l.phase * 4) * 1.5;
      tmp.p.set(x, y, z);
      tmp.e.set(Math.sin(t * 0.3 + l.phase * 7) * 0.15, a, Math.cos(t * 0.27 + l.phase * 5) * 0.15);
      tmp.q.setFromEuler(tmp.e);
      tmp.s.setScalar(l.scale);
      tmp.m.compose(tmp.p, tmp.q, tmp.s);
      mesh.setMatrixAt(i, tmp.m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}

export function Octopi({ homes, perHome, seed = 9 }: { homes: FloaterHome[]; perHome: number; seed?: number }) {
  const { mesh, layout } = useSwarm("octopus", homes, perHome, seed, OCTO_PALETTE);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3(), p: new THREE.Vector3() }), []);
  const travelled = useMemo(() => layout.map((l) => l.a), [layout]);
  const last = useMemo(() => ({ t: floraGlobals.uTime.value }), []);
  useFrame(() => {
    const t = floraGlobals.uTime.value;
    const dt = Math.min(0.05, Math.max(0, t - last.t));
    last.t = t;
    layout.forEach((l, i) => {
      // Surge on each jet, coast between.
      const ph = t * 0.55 + l.phase * Math.PI * 2;
      const jet = Math.pow(Math.max(0, Math.sin(ph)), 3);
      travelled[i] += l.w * dt * (0.35 + 2.2 * jet) * 2;
      const a = travelled[i];
      const x = l.h.x + Math.cos(a) * l.r;
      const z = l.h.z + Math.sin(a) * l.r;
      const y = terrainHeight(x, z) + l.height + Math.sin(t * 0.17 + l.phase * 6) * 2.5;
      // Head first along the circle, tipped forward into the swim.
      const heading = Math.atan2(-Math.sin(a) * Math.sign(l.w), Math.cos(a) * Math.sign(l.w));
      tmp.p.set(x, y, z);
      tmp.e.set(0.55 + jet * 0.25, heading, 0, "YXZ");
      tmp.q.setFromEuler(tmp.e);
      tmp.s.setScalar(l.scale);
      tmp.m.compose(tmp.p, tmp.q, tmp.s);
      mesh.setMatrixAt(i, tmp.m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
