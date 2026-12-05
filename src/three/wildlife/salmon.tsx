"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { createRng } from "@/lib/random";
import { RIVERS, riverLevelAt, type River } from "../layout";
import { creatureMaterial, cone, ellipsoid, merge } from "./creatureParts";

/**
 * Salmon running upstream: now and then one leaps clear of the water on an
 * arc, flexing as it goes, and lands with a ring of spray. They jump where
 * the river runs near the accounts, so the camera is likely to see them.
 */

interface Site {
  x: number;
  z: number;
  y: number;
  /** Upstream heading. */
  yaw: number;
}

function salmonGeometry() {
  return merge([
    ellipsoid([0.13, 0.16, 0.5], [0, 0, 0], "#8a9aa0", { under: "#e8e2d8" }),
    ellipsoid([0.1, 0.1, 0.12], [0, 0.02, 0.44], "#6a5a4e"),
    ellipsoid([0.06, 0.03, 0.06], [0, 0.17, 0.0], "#5a6a70"),
    cone(0.12, 0.28, [0, 0, -0.62], "#7a8a90", [-Math.PI / 2, 0, 0], 4),
    ellipsoid([0.02, 0.14, 0.1], [0, 0, -0.72], "#7a8a90"),
  ]);
}

/** River points close to the accounts, spread out, where the water is open. */
export function salmonSites(near: THREE.Vector3[], max: number): Site[] {
  const out: Site[] = [];
  const candidates: { river: River; i: number; d: number }[] = [];
  for (const river of RIVERS) {
    for (let i = 2; i < river.path.length - 2; i += 2) {
      if (river.widths[i] < 3 || river.open[i] < 0.25) continue;
      const p = river.path[i];
      let d = Infinity;
      for (const n of near) d = Math.min(d, Math.hypot(p.x - n.x, p.y - n.z));
      if (d < 220) candidates.push({ river, i, d });
    }
  }
  candidates.sort((a, b) => a.d - b.d);
  for (const c of candidates) {
    const p = c.river.path[c.i];
    if (out.some((s) => Math.hypot(s.x - p.x, s.z - p.y) < 90)) continue;
    const prev = c.river.path[c.i - 1];
    out.push({ x: p.x, z: p.y, y: riverLevelAt(c.river, c.i), yaw: Math.atan2(prev.x - p.x, prev.y - p.y) });
    if (out.length >= max) break;
  }
  return out;
}

function Leaper({ site, seed }: { site: Site; seed: number }) {
  const geometry = useMemo(salmonGeometry, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const mat = creatureMaterial();
  const fish = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#eef6f8", transparent: true, opacity: 0, depthWrite: false }), []);
  const st = useRef({ rng: createRng(seed), t: -1, wait: 2 + (seed % 5), ox: 0, oz: 0, splash: 1, sx: 0, sz: 0 });
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = st.current;
    const f = fish.current;
    if (!f) return;
    const along = new THREE.Vector3(Math.sin(site.yaw), 0, Math.cos(site.yaw));
    if (s.t < 0) {
      f.visible = false;
      s.wait -= dt;
      if (s.wait <= 0) {
        s.t = 0;
        s.ox = s.rng.gauss() * 2.5;
        s.oz = s.rng.gauss() * 2.5;
      }
    } else {
      // About a second in the air: up and over in a parabola, upstream.
      s.t += dt / 0.95;
      const k = Math.min(1, s.t);
      const h = 4 * k * (1 - k) * 1.5;
      f.visible = true;
      f.position.set(site.x + s.ox + along.x * (k - 0.5) * 2.6, site.y + h - 0.15, site.z + s.oz + along.z * (k - 0.5) * 2.6);
      f.rotation.set(-(1 - 2 * k) * 1.0, site.yaw, Math.sin(k * Math.PI * 3) * 0.25);
      if (k >= 1) {
        s.t = -1;
        s.wait = s.rng.range(2.5, 7);
        s.splash = 0;
        s.sx = f.position.x;
        s.sz = f.position.z;
      }
    }
    // A ring of spray where it lands.
    if (ring.current) {
      s.splash = Math.min(1, s.splash + dt / 0.7);
      ring.current.visible = s.splash < 1;
      ring.current.position.set(s.sx, site.y + 0.05, s.sz);
      ring.current.scale.setScalar(0.4 + s.splash * 1.6);
      ringMat.opacity = (1 - s.splash) * 0.6;
    }
  });
  return (
    <>
      <group ref={fish} visible={false} scale={1.2}>
        <mesh geometry={geometry} material={mat} />
      </group>
      <mesh ref={ring} material={ringMat} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.8, 1, 24]} />
      </mesh>
    </>
  );
}

export function Salmon({ near, max = 4 }: { near: THREE.Vector3[]; max?: number }) {
  const sites = useMemo(() => salmonSites(near, max), [near, max]);
  return (
    <>
      {sites.map((s, i) => (
        <Leaper key={i} site={s} seed={i * 97 + 11} />
      ))}
    </>
  );
}
