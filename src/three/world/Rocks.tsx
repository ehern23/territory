"use client";

import { useBiomeStore } from "@/store/useBiomeStore";
import { BIOMES } from "../biomes/biomes";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { genesis } from "../genesis/genesisState";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { createRng, seededRng } from "@/lib/random";
import { overCave } from "../falcon/lair";
import { barkParameters } from "../flora/barkMaps";
import { floraGlobals } from "../flora/floraMaterials";
import { propScans, type PropScan } from "../scans";
import { CANOPY_GLSL, canopyUniforms } from "./canopyMap";
import {
  GLADE_RADIUS,
  RIVERS,
  accountClearings,
  fbm,
  groundCover,
  lakeDistance,
  terrainHeight,
} from "../layout";

/**
 * Boulders, stumps and fallen logs, photo-scanned (see three/scans) and set
 * down where a river or a storm would leave them.
 *
 * Without the scans they are made here instead. Rocks are displaced, flattened icosahedra with
 * moss on their upper faces; they gather along the stream banks and lie
 * scattered through the forest. Logs are bark-textured trunks lying in the
 * leaf litter with a mossy top.
 */

function rockGeometry(seed: number) {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const o = seed * 13.7;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n =
      0.72 +
      0.42 * fbm(v.x * 1.3 + o, v.z * 1.3 + v.y * 0.7 - o, 4) +
      0.18 * Math.abs(fbm(v.x * 4 + o, v.y * 4 + v.z * 2, 2) - 0.5);
    v.multiplyScalar(n);
    v.y = v.y * 0.62 + 0.25;
    // Flatten facets a little for a fractured look.
    v.x = Math.round(v.x * 5) / 5 * 0.25 + v.x * 0.75;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const STONE = { made: "#8a857c", scanned: "#b9b4aa" };

function rockMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(STONE.made), roughness: 0.92, metalness: 0, envMapIntensity: 0.5 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRockN;\nvarying vec3 vRockP;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         mat3 rm = mat3(instanceMatrix);
         vRockN = normalize(rm * normal);
         vRockP = (instanceMatrix * vec4(position, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRockN;\nvarying vec3 vRockP;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         float grain = fract(sin(dot(floor(vRockP * 3.1), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
         float streak = 0.5 + 0.5 * sin(vRockP.y * 6.0 + vRockP.x * 1.3);
         diffuseColor.rgb *= 0.78 + 0.18 * grain + 0.1 * streak;
         float moss = smoothstep(0.45, 0.85, vRockN.y);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.33, 0.12) * (0.8 + 0.4 * grain), moss * 0.85);`,
      );
  };
  m.customProgramCacheKey = () => "territory-rock-v1";
  return m;
}

/** Centre a scan on its footprint and give it the size the placements expect. */
function seated(prop: PropScan, fit: (size: THREE.Vector3) => THREE.Vector3, sink: number) {
  const g = prop.geometry.clone();
  g.computeBoundingBox();
  const size = g.boundingBox!.getSize(new THREE.Vector3());
  if (size.z > size.x) {
    g.rotateY(Math.PI / 2);
    g.computeBoundingBox();
    g.boundingBox!.getSize(size);
  }
  const mid = g.boundingBox!.getCenter(new THREE.Vector3());
  g.translate(-mid.x, -g.boundingBox!.min.y, -mid.z);
  const k = fit(size);
  g.scale(k.x, k.y, k.z);
  g.translate(0, sink, 0);
  return g;
}

/** Scanned stone or wood: snow settles on it, trees shade it, and moss joins the browns and greys. */
function propMaterial(prop: PropScan, tint: string, moss: number) {
  const m = new THREE.MeshStandardMaterial({ map: prop.map, normalMap: prop.normalMap, color: new THREE.Color(tint), roughness: 0.93, metalness: 0, envMapIntensity: 0.4 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, canopyUniforms, { uSeasons: floraGlobals.uSeasons });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPropN;\nvarying vec3 vPropP;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         vPropN = normalize(mat3(instanceMatrix) * normal);
         vPropP = (instanceMatrix * vec4(position, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform vec3 uSeasons;\nvarying vec3 vPropN;\nvarying vec3 vPropP;\n${CANOPY_GLSL}`)
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
         float propL = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
         float top = normalize(vPropN).y;
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.86, 0.24) * propL, smoothstep(0.35, 0.9, top + propL) * ${moss.toFixed(2)});
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.79, 0.86), uSeasons.y * smoothstep(0.3, 0.62, top + propL * 0.5) * 0.94);`,
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
         reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.66, 0.76, 0.56), canopyShade(vPropP.xz, 1.5)) * (0.55 + 0.45 * smoothstep(-0.7, 0.4, top));`,
      );
  };
  m.customProgramCacheKey = () => `territory-prop-v1-${moss}`;
  return m;
}

function nearGlade(x: number, z: number, r: number) {
  return accountClearings().some((c) => Math.hypot(x - c.x, z - c.z) < r);
}

interface Placement {
  matrix: THREE.Matrix4;
}

const rockCache = new Map<number,Placement[][]>();
export function placeRocks(count: number): Placement[][] {
  const cached = rockCache.get(count);
  if(cached)return cached;
  const rng = seededRng("rocks", count);
  const out: Placement[][] = [[], [], []];
  const push = (x: number, z: number, s: number) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.gauss() * 0.15, rng.range(0, Math.PI * 2), rng.gauss() * 0.15));
    const sc = new THREE.Vector3(s * rng.range(0.9, 1.5), s * rng.range(0.6, 1.1), s * rng.range(0.9, 1.4));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, terrainHeight(x, z) - s * 0.35, z), q, sc);
    const set = rng.int(0, 2);
    // Not on the roof of the messenger's cave (decided after the dice, so every other rock keeps its place).
    if (!overCave(x, z)) out[set].push({ matrix: m });
  };
  // River banks: clusters of rocks, some in the water; boulders choke the falls.
  for (const river of RIVERS) {
    const path = river.path;
    for (let i = 0; i < path.length; i += 2) {
      const p = path[i];
      if (lakeDistance(p.x, p.y) < 1.1 || Math.hypot(p.x, p.y + 80) > 1700) continue;
      const prev = path[Math.max(0, i - 1)];
      const next = path[Math.min(path.length - 1, i + 1)];
      const side = new THREE.Vector2(-(next.y - prev.y), next.x - prev.x).normalize();
      const w = river.widths[i];
      const steep = i < path.length - 1 && river.levels[i] - river.levels[i + 1] > 4;
      const n = steep ? rng.int(2, 5) : rng.int(0, 3);
      for (let k = 0; k < n; k++) {
        // Beside a falls the boulders sit on the ledges either side, never on the sheet.
        const off = (rng.chance(0.5) ? 1 : -1) * w * (steep ? rng.range(1.5, 2.3) : rng.range(0.5, 1.6));
        const x = p.x + side.x * off + rng.gauss() * 2;
        const z = p.y + side.y * off + rng.gauss() * 2;
        if (nearGlade(x, z, GLADE_RADIUS * 0.6)) continue;
        // A boulder cannot rest on a cliff face.
        const grade = Math.hypot(terrainHeight(x + 2, z) - terrainHeight(x - 2, z), terrainHeight(x, z + 2) - terrainHeight(x, z - 2)) / 4;
        if (grade > 0.7) continue;
        push(x, z, rng.range(0.6, 2.4) * (0.75 + w / 24) * (steep ? 1.5 : 1));
      }
    }
  }
  // Scattered through the forest and up into the foothills.
  let guard = 0;
  let made = 0;
  while (made < count && guard < count * 8) {
    guard++;
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * 1300;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r - 120;
    const c = groundCover(x, z);
    if (c.water > 0.1 || nearGlade(x, z, GLADE_RADIUS * 0.9)) continue;
    const big = rng.chance(0.12 + c.rock * 0.5);
    push(x, z, big ? rng.range(2.5, 6) : rng.range(0.7, 2.2));
    made++;
  }
  rockCache.set(count,out);
  return out;
}

function logGeometry() {
  const g = new THREE.CylinderGeometry(0.42, 0.5, 1, 12, 6, false);
  g.rotateZ(Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const rng = createRng(3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    // Slight sag and knots.
    p.setY(i, p.getY(i) - Math.cos(x * Math.PI) * 0.04 + (rng.next() - 0.5) * 0.03);
  }
  g.computeVertexNormals();
  return g;
}

function placeLogs(count: number) {
  const rng = seededRng("logs", count);
  const out: THREE.Matrix4[] = [];
  let guard = 0;
  while (out.length < count && guard < count * 10) {
    guard++;
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * 850;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r - 120;
    const c = groundCover(x, z);
    if (c.water > 0.05 || c.trees < 0.3 || nearGlade(x, z, GLADE_RADIUS * 1.1) || overCave(x, z)) continue;
    const len = rng.range(8, 26);
    const rad = rng.range(0.8, 1.5) * (0.7 + len / 38);
    const yaw = rng.range(0, Math.PI * 2);
    const y0 = terrainHeight(x, z);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y0 + rad * 0.32, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, rng.gauss() * 0.04)),
      new THREE.Vector3(len, rad, rad),
    );
    out.push(m);
  }
  return out;
}

function placeStumps(count: number) {
  const rng = seededRng("stumps", count);
  const out: THREE.Matrix4[] = [];
  for (let guard = 0; out.length < count && guard < count * 10; guard++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * 800;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r - 120;
    const c = groundCover(x, z);
    if (c.water > 0.05 || c.trees < 0.3 || nearGlade(x, z, GLADE_RADIUS) || overCave(x, z)) continue;
    const s = rng.range(1.5, 3.1);
    out.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, terrainHeight(x, z), z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.gauss() * 0.05, rng.range(0, Math.PI * 2), rng.gauss() * 0.05)),
        new THREE.Vector3(s, s * rng.range(0.7, 1.25), s),
      ),
    );
  }
  return out;
}

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, list: THREE.Matrix4[], shadows: boolean) {
  const m = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length));
  list.forEach((matrix, k) => m.setMatrixAt(k, matrix));
  m.count = list.length;
  m.userData.full = list.length;
  m.castShadow = shadows;
  m.receiveShadow = true;
  m.raycast = () => undefined;
  m.instanceMatrix.needsUpdate = true;
  m.computeBoundingSphere();
  return m;
}

/** Bark tubes with a mossy top, for when there are no scans. */
function logMaterial() {
  const m = new THREE.MeshStandardMaterial({ ...barkParameters("oak"), color: new THREE.Color("#7d7468"), roughness: 0.95 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vUpN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvUpN = normalize(mat3(instanceMatrix) * normal).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vUpN;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.32, 0.1), smoothstep(0.3, 0.9, vUpN) * 0.8);`,
      );
  };
  m.customProgramCacheKey = () => "territory-log-v1";
  return m;
}

export function Rocks() {
  const isTouch = useTerritoryStore((s) => s.isTouch);
  const deadfall = BIOMES[useBiomeStore((s) => s.biome)].deadfall ?? 1;
  const { meshes, stone } = useMemo(() => {
    const scans = propScans();
    const placed = placeRocks(isTouch ? 260 : 620).map((set) => set.map((p) => p.matrix));
    const logs = placeLogs(Math.round((isTouch ? 30 : 110) * deadfall));
    const shadows = !isTouch;
    if (!scans) {
      const stone = rockMaterial();
      return { stone, meshes: [...placed.map((list, i) => instanced(rockGeometry(i + 1), stone, list, shadows)), instanced(logGeometry(), logMaterial(), logs, shadows)] };
    }
    const { rocks, stump, trunk } = scans;
    const stone = propMaterial(rocks[0], STONE.scanned, 0.35);
    // Three sets of places, six stones: deal each set out between two.
    const meshes = rocks.map((rock, i) => {
      const geometry = seated(rock, (s) => new THREE.Vector3().setScalar(4 / (s.x + s.z)), -0.18);
      const list = placed[i % 3].filter((_, k) => k % 2 === Math.floor(i / 3) % 2);
      return instanced(geometry, stone, list, shadows);
    });
    meshes.push(
      instanced(seated(stump, (s) => new THREE.Vector3().setScalar(2 / (s.x + s.z)), -0.06), propMaterial(stump, "#a89c8c", 0.4), placeStumps(Math.round((isTouch ? 24 : 64) * deadfall)), shadows),
      instanced(seated(trunk, (s) => new THREE.Vector3(1 / s.x, 1 / s.y, 1 / s.z), -0.42), propMaterial(trunk, "#a39685", 0.45), logs, shadows),
    );
    return { stone, meshes };
  }, [isTouch, deadfall]);

  // Genesis: boulders and deadfall are set down one at a time.
  useFrame(() => {
    const k = genesis.running ? genesis.frame.rocks : 1;
    stone.color.set(propScans() ? STONE.scanned : STONE.made).multiplyScalar(0.26 + 0.74 * (genesis.running ? genesis.frame.life : 1));
    for (const m of meshes) {
      const full = m.userData.full as number;
      const n = k >= 1 ? full : Math.floor(full * k);
      if (m.count !== n) m.count = n;
    }
  });

  useEffect(
    () => () => {
      for (const m of meshes) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    },
    [meshes],
  );

  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </group>
  );
}
