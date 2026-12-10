"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { createRng } from "@/lib/random";
import { accountIds, accountPosition, riverAt, terrainHeight } from "../layout";
import { getAccountTree } from "../flora/accountTrees";
import { floraGlobals } from "../flora/floraMaterials";
import { cone, creatureMaterial, ellipsoid, limb, merge } from "./creatureParts";
import { Walker, type Driver } from "./rig";
import { BLACK_BEAR } from "./species";
import { salmonSites } from "./salmon";

/**
 * Behaviours the ecology research says belong in this forest (see
 * data/ecology): a bear fishing the salmon pool while the run is on, and a
 * bald eagle nest in a tall tree by the river.
 */

/* ------------------------------------------------------------------------ */
/* A bear fishing the salmon pool                                            */
/* ------------------------------------------------------------------------ */

/**
 * Stands in the shallows at the edge of the pool, facing upstream, head low
 * over the water; every few seconds it lunges and swipes, and the water rings
 * where it struck.
 */
function fishingDriver(site: { x: number; z: number; y: number; yaw: number }, seed: number, onStrike: (x: number, z: number) => void): Driver {
  const rng = createRng(seed);
  const along = new THREE.Vector2(Math.sin(site.yaw), Math.cos(site.yaw));
  const across = new THREE.Vector2(along.y, -along.x);
  // Walk out from mid-channel until the bed is shallow enough to stand in.
  let off = 2;
  for (let d = 2; d < 22; d += 0.5) {
    off = d;
    const x = site.x + across.x * d;
    const z = site.z + across.y * d;
    if (terrainHeight(x, z) > site.y - 0.55) break;
  }
  const home = { x: site.x + across.x * off, z: site.z + across.y * off };
  const st = { t: 0, next: rng.range(2, 5), lunge: -1, shift: 0 };
  return ({ dt }) => {
    st.t += dt;
    let graze = 0.55 + 0.12 * Math.sin(st.t * 0.9 + seed);
    let reach = 0;
    if (st.lunge < 0) {
      st.next -= dt;
      if (st.next <= 0) st.lunge = 0;
    } else {
      st.lunge += dt / 0.7;
      const k = Math.min(1, st.lunge);
      // Forward and down fast, then back up slowly.
      reach = Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * (1 - Math.max(0, k - 0.6) / 0.4);
      graze = 0.55 + 0.45 * reach;
      if (k > 0.35 && k - dt / 0.7 <= 0.35) onStrike(home.x + along.x * 2.6 - across.x * 1.2, home.z + along.y * 2.6 - across.y * 1.2);
      if (k >= 1) {
        st.lunge = -1;
        st.next = rng.range(3, 8);
        // Now and then it shifts its footing along the bank.
        st.shift = Math.max(-2.5, Math.min(2.5, st.shift + rng.gauss() * 1.2));
      }
    }
    return {
      visible: true,
      x: home.x + along.x * (reach * 0.9 + st.shift) - across.x * reach * 0.5,
      z: home.z + along.y * (reach * 0.9 + st.shift) - across.y * reach * 0.5,
      // Faces upstream, angled a little toward the channel.
      yaw: site.yaw + 0.45 + Math.sin(st.t * 0.3) * 0.08,
      speed: reach > 0.05 ? 0.6 : 0,
      graze,
    };
  };
}

export function BearFishing({ near }: { near: THREE.Vector3[] }) {
  const site = useMemo(() => salmonSites(near, 1)[0], [near]);
  const ring = useRef<THREE.Mesh>(null);
  const splash = useRef({ t: 1, x: 0, z: 0 });
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#eef6f8", transparent: true, opacity: 0, depthWrite: false }), []);
  useEffect(() => () => ringMat.dispose(), [ringMat]);
  const drive = useMemo(
    () =>
      site
        ? fishingDriver(site, 77, (x, z) => {
            splash.current = { t: 0, x, z };
          })
        : null,
    [site],
  );
  useFrame((_, rawDt) => {
    const r = ring.current;
    if (!r || !site) return;
    const s = splash.current;
    s.t = Math.min(1, s.t + Math.min(rawDt, 0.05) / 0.8);
    r.visible = s.t < 1;
    r.position.set(s.x, site.y + 0.06, s.z);
    r.scale.setScalar(0.6 + s.t * 2.4);
    ringMat.opacity = (1 - s.t) * 0.7;
  });
  if (!site || !drive) return null;
  return (
    <>
      <Walker species={BLACK_BEAR} drive={drive} scale={1.3} />
      <mesh ref={ring} material={ringMat} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.8, 1, 28]} />
      </mesh>
    </>
  );
}

/* ------------------------------------------------------------------------ */
/* A bald eagle nest                                                         */
/* ------------------------------------------------------------------------ */

function nestGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const rng = createRng(4401);
  const sticks = ["#6a5238", "#5a4430", "#7a6244", "#4e3c2a"];
  // A broad, deep bowl of sticks: rings of tilted twigs, wider at the top.
  for (let layer = 0; layer < 4; layer++) {
    const r = 0.75 + layer * 0.14;
    const y = layer * 0.16;
    const n = 14 + layer * 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng.range(-0.15, 0.15);
      const a2 = a + rng.range(0.5, 0.9);
      parts.push(
        limb(
          new THREE.Vector3(Math.cos(a) * r, y + rng.range(-0.04, 0.04), Math.sin(a) * r),
          new THREE.Vector3(Math.cos(a2) * (r + rng.range(-0.08, 0.12)), y + rng.range(0.02, 0.12), Math.sin(a2) * (r + rng.range(-0.08, 0.12))),
          0.045,
          0.03,
          sticks[(i + layer) % sticks.length],
          5,
        ),
      );
    }
  }
  parts.push(ellipsoid([0.8, 0.22, 0.8], [0, 0.1, 0], "#5a4632"));
  parts.push(ellipsoid([0.72, 0.08, 0.72], [0, 0.42, 0], "#8a7a58"));
  return merge(parts);
}

/** A perched bald eagle, about a metre tall: dark body, white head and tail, yellow beak and feet. */
function perchedEagleGeometry() {
  return {
    body: merge([
      ellipsoid([0.2, 0.32, 0.2], [0, 0.42, 0], "#3a2a1e"),
      ellipsoid([0.22, 0.26, 0.16], [0, 0.38, -0.04], "#33251a"),
      ellipsoid([0.09, 0.04, 0.28], [0, 0.14, -0.22], "#f2eee4", { rot: [0.9, 0, 0] }),
      cone(0.035, 0.12, [0.07, 0.06, 0.04], "#e8b030", [0, 0, 0], 4),
      cone(0.035, 0.12, [-0.07, 0.06, 0.04], "#e8b030", [0, 0, 0], 4),
    ]),
    head: merge([
      ellipsoid([0.12, 0.12, 0.14], [0, 0, 0], "#f2eee4"),
      cone(0.045, 0.12, [0, -0.01, 0.15], "#e8b030", [Math.PI / 2 + 0.3, 0, 0], 4),
      ellipsoid([0.02, 0.02, 0.02], [0.07, 0.03, 0.08], "#1a1208"),
      ellipsoid([0.02, 0.02, 0.02], [-0.07, 0.03, 0.08], "#1a1208"),
    ]),
  };
}

/** The tallest account tree near a river: where eagles would choose to nest. */
function nestTree(): { id: string; top: THREE.Vector3 } | null {
  let best: { id: string; top: THREE.Vector3; score: number } | null = null;
  for (const id of accountIds()) {
    const model = getAccountTree(id);
    if (!model) continue;
    const p = accountPosition(id);
    const water = riverAt(p.x, p.z).d;
    const score = model.shape.crownTop - Math.max(0, water - 60) * 0.35;
    if (!best || score > best.score) best = { id, top: p.clone().add(new THREE.Vector3(0, model.shape.crownTop - 1.5, 0)), score };
  }
  return best ? { id: best.id, top: best.top } : null;
}

const NEST_SCALE = 3;

/**
 * The nest sits at the top of a tall crown by the water. In nesting season a
 * pair tends it: one sits low in the bowl, the other stands on the rim and
 * keeps watch. Out of season a lone eagle stops by now and then.
 */
export function EagleNest({ nesting }: { nesting: boolean }) {
  const site = useMemo(nestTree, []);
  const nest = useMemo(nestGeometry, []);
  const eagle = useMemo(perchedEagleGeometry, []);
  useEffect(
    () => () => {
      nest.dispose();
      eagle.body.dispose();
      eagle.head.dispose();
    },
    [nest, eagle],
  );
  const mat = creatureMaterial();
  const watcher = useRef<THREE.Group>(null);
  const watcherHead = useRef<THREE.Mesh>(null);
  const sitterHead = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const t = floraGlobals.uTime.value;
    // Quick, bird-like head turns: hold, snap, hold.
    if (watcherHead.current) watcherHead.current.rotation.y = Math.round(Math.sin(t * 0.35) * 2) * 0.45;
    if (sitterHead.current) sitterHead.current.rotation.y = Math.round(Math.sin(t * 0.22 + 2) * 2) * 0.35;
    // Out of season the visitor comes and goes.
    if (watcher.current) watcher.current.visible = nesting || Math.sin(t * 0.05) > -0.2;
  });
  if (!site) return null;
  return (
    <group position={site.top} scale={NEST_SCALE}>
      <mesh geometry={nest} material={mat} castShadow />
      <group ref={watcher} position={[0.9, 0.42, 0.1]} rotation={[0, -0.6, 0]}>
        <mesh geometry={eagle.body} material={mat} castShadow />
        <mesh ref={watcherHead} geometry={eagle.head} material={mat} position={[0, 0.78, 0.04]} castShadow />
      </group>
      {nesting && (
        <group position={[-0.1, 0.1, -0.05]} rotation={[0, 2.2, 0]}>
          <mesh geometry={eagle.body} material={mat} />
          <mesh ref={sitterHead} geometry={eagle.head} material={mat} position={[0, 0.72, 0.04]} />
        </group>
      )}
    </group>
  );
}
