"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { genesis, genesisGroundY } from "../genesis/genesisState";
import * as THREE from "three";
import { createRng } from "@/lib/random";
import { fbm, noise2 } from "../layout";
import { creatureMaterial, limb, merge } from "../wildlife/creatureParts";
import { stoneMaterial } from "./props";
import { CAVE_WIDE, JUT, lairSite, sillRocks } from "./lair";

/**
 * The cave: a shoulder of rock standing out of the cliff, an arch broken
 * through it, a sill to land on and a great nest of branches just inside.
 * Built round its own floor: the sill is at the origin and it opens along +Z.
 */

const WIDE = CAVE_WIDE;
const HIGH = 18;
/** How far the cave runs back into the mountain: deep enough to stand well back from a Quetzalcoatlus on the sill. */
export const DEEP = 46;

/** The arch, from one foot over the top to the other: angle 0 to 1, distance out from the rim. */
function arch(a: number, out: number): [number, number] {
  const t = a * Math.PI;
  const wob = 1 + (fbm(a * 5 + 3, out * 2 + 1, 3) - 0.48) * (0.5 + out * 0.5);
  // A crooked mouth, taller to one side, in a shoulder that runs off along the cliff.
  const lean = 1 + 0.28 * Math.cos(t + 0.5);
  const along = -Math.cos(t) * WIDE * (1 + out * 1.9) * wob + out * 9;
  return [along, Math.pow(Math.sin(t), 0.72) * HIGH * (1 + out * 0.62) * wob * lean - 1.5 - out * 6];
}

function sheet(rows: number, cols: number, at: (u: number, v: number) => { p: [number, number, number]; c: number }) {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const { p, c } = at(i / rows, j / cols);
      pos.push(...p);
      col.push(c, c * 0.98, c * 0.95);
    }
  const w = cols + 1;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) idx.push(i * w + j, i * w + j + 1, (i + 1) * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function rockGeometries() {
  // The shoulder round the arch, falling back into the hill the further out it goes.
  const face = sheet(26, 54, (u, v) => {
    const out = u * 1.5;
    const [x, y] = arch(v, out);
    const rough = (fbm(x * 0.11 + 7, y * 0.11 - 3, 4) - 0.48) * 9 * Math.min(1, u * 5) + Math.abs(noise2(y * 0.32, x * 0.05) - 0.5) * 2.4 * Math.min(1, u * 4);
    return { p: [x, y, rough - Math.pow(u, 1.5) * (JUT + 24) + 0.8 * Math.sin(Math.min(1, u * 6) * Math.PI)], c: 0.72 + 0.28 * Math.min(1, u * 4) };
  });
  // The inside: lit for a few metres, then dark.
  const hole = sheet(30, 40, (u, v) => {
    const [x, y] = arch(v, 0);
    const shrink = 1 - u * 0.4;
    const wall = (noise2(v * 14, u * 14) - 0.5) * 1.6 + (fbm(v * 6 + 2, u * 9, 3) - 0.48) * 2.4 * Math.min(1, u * 6);
    return { p: [x * shrink + wall, y * shrink + Math.max(0, wall) * 0.3, -u * DEEP], c: 0.72 * Math.pow(1 - u, 2.6) + 0.012 };
  });
  // Its floor, worn smooth, and its far end.
  const floor = sheet(24, 12, (u, v) => {
    const half = WIDE * (1 - u * 0.4);
    const x = (v * 2 - 1) * half;
    const rise = Math.pow(Math.abs(v * 2 - 1), 4) * 1.4 + (fbm(x * 0.2 + 4, u * 8, 3) - 0.48) * 0.5;
    return { p: [x, -0.1 + rise, -u * DEEP], c: 0.6 * Math.pow(1 - u, 2.4) + 0.012 };
  });
  const back = sheet(1, 40, (u, v) => {
    const [x, y] = arch(v, 0);
    return { p: [x * 0.6 * (1 - u), y * 0.6 * (1 - u), -DEEP], c: 0.012 };
  });
  const [sill, foot] = sillRocks();
  const parts = [face, hole, floor, back, sill, foot];
  for (const g of parts) g.computeVertexNormals();
  return parts;
}

/** A ring of whole branches, laid round and round. */
function nest() {
  const rng = createRng(6604);
  const wood = ["#6a5238", "#5a4430", "#7a6244", "#4e3c2a"];
  const parts: THREE.BufferGeometry[] = [];
  for (let layer = 0; layer < 5; layer++) {
    const r = 5.2 + layer * 0.55;
    const n = 20 + layer * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng.range(-0.1, 0.1);
      const b = a + rng.range(0.4, 0.75);
      const y = layer * 0.46;
      parts.push(
        limb(
          new THREE.Vector3(Math.cos(a) * (r + rng.range(-0.3, 0.5)), y + rng.range(-0.15, 0.2), Math.sin(a) * (r + rng.range(-0.3, 0.5)) * 0.8),
          new THREE.Vector3(Math.cos(b) * (r + rng.range(-0.3, 0.7)), y + rng.range(0.1, 0.6), Math.sin(b) * (r + rng.range(-0.3, 0.7)) * 0.8),
          0.2,
          0.1,
          wood[(i + layer) % wood.length],
          6,
        ),
      );
    }
  }
  return merge(parts);
}

/** The cave stands in every world; only the Quetzalcoatlus has built a nest in it. */
export function Lair({ nest: nested, contact }: { nest: boolean; contact: THREE.Vector4 }) {
  const { mouth, yaw } = useMemo(lairSite, []);
  const rocks = useMemo(rockGeometries, []);
  const sticks = useMemo(nest, []);
  const stone = useMemo(() => stoneMaterial(contact), [contact]);
  // While the film builds the world the cave rises with its cliff, and is not there at all while the plates
  // are still travelling under the sea, nor before its cliff has risen.
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    if (!genesis.running) {
      if (!g.position.equals(mouth) || !g.visible) {
        g.position.copy(mouth);
        g.visible = true;
      }
      return;
    }
    const y = genesisGroundY(mouth.x, mouth.z, mouth.y, genesis.frame);
    // Slide the ledge out of solid basalt with the other outcrops, after
    // uplift. A pale rock hanging ahead of the lava reads as detached.
    const inset = (JUT + HIGH) * (1 - THREE.MathUtils.smoothstep(genesis.frame.rocks, 0, 1));
    g.visible = genesis.frame.rocks > 0;
    g.position.set(mouth.x - Math.sin(yaw) * inset, y, mouth.z - Math.cos(yaw) * inset);
  });
  useEffect(
    () => () => {
      for (const g of rocks) g.dispose();
      sticks.dispose();
      stone.dispose();
    },
    [rocks, sticks, stone],
  );
  return (
    <group ref={group} position={mouth} userData={{ lair: true }} rotation={[0, yaw, 0]}>
      {rocks.map((g, i) => (
        <mesh key={i} geometry={g} material={stone} castShadow receiveShadow raycast={() => undefined} />
      ))}
      {nested && <mesh geometry={sticks} material={creatureMaterial()} position={[0, 0.2, -1.5]} castShadow raycast={() => undefined} />}
    </group>
  );
}
