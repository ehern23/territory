"use client";

import { getFoliageAtlas } from "../flora/foliageAtlas";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useBiomeStore } from "@/store/useBiomeStore";
import { BIOMES } from "../biomes/biomes";
import { patchCenter } from "../explore/patch";
import { createRng } from "@/lib/random";
import { UNFLIPPED_NORMAL, floraGlobals } from "../flora/floraMaterials";
import { WORLD_MAP_GLSL, getWorldMaps, worldMapUniforms } from "./worldMaps";
import { CANOPY_GLSL, canopyUniforms } from "./canopyMap";
import { getFernAtlas, getFlowerAtlas, getGrassAtlas } from "./atlases";
import { leafScan } from "../scans";
import { GEN_GROW_GLSL, genesisUniforms } from "../genesis/genesisState";

/** Genesis stage that grows each layer (see three/genesis). */
const GENESIS_STAGE = {
  grass: genesisUniforms.uGenGrass,
  ferns: genesisUniforms.uGenFerns,
  flowers: genesisUniforms.uGenFlowers,
  pebbles: genesisUniforms.uGenPebbles,
  saplings: genesisUniforms.uGenFerns,
} as const;

/**
 * Ground cover that exists everywhere.
 *
 * Each layer is a fixed set of instances spread over a square patch that
 * travels with the camera: positions wrap toroidally, so as the view moves
 * the same instances reappear ahead of it. Height and density come from the
 * world maps in the vertex shader, so there is no per-frame CPU work and the
 * cost is the same whether you are in a glade or on the far side of the map.
 */

type Channel = "grass" | "ferns" | "flowers" | "pebbles" | "saplings";

interface LayerSpec {
  channel: Channel;
  count: number;
  size: number;
  geometry: () => THREE.BufferGeometry;
  material: () => THREE.MeshStandardMaterial;
  scale: [number, number];
  /** Extra vertical stretch range. */
  stretch: [number, number];
  sink: number;
  wind: number;
  /** Atlas laid out as N cells side by side; one is picked per instance. */
  cells?: number;
  /** How much light comes through its leaves from behind. */
  glow?: number;
}

/** Plants gather in beds a few strides across, with bare litter between. */
const DRIFT = "smoothstep(-0.5, 0.9, sin(dot(cWorld, vec2(0.11, 0.07)) + 1.7 * sin(cWorld.y * 0.09)) + 0.7 * sin(dot(cWorld, vec2(-0.13, 0.19))))";

const CHANNEL_EXPR: Record<Channel, string> = {
  grass: "cov.r",
  ferns: `max(cov.g, uUnderstory * ${DRIFT} * (1.0 - smoothstep(0.02, 0.2, cov.a)))`,
  // The first meadow is thick with flowers wherever the land is open (uGenBloom; zero once the forest has grown).
  flowers: "max(cov.b, uGenBloom * 0.85 * smoothstep(0.78, 1.0, cov.r) * (1.0 - cov.a))",
  // Saplings come up in loose drifts where the ferns are, thickest where a gap in the trees lets the light down.
  saplings: "max(cov.g, uUnderstory * 0.8 * (1.0 - smoothstep(0.02, 0.2, cov.a))) * smoothstep(0.1, 0.9, sin(cWorld.x * 0.043 + 2.0 * sin(cWorld.y * 0.021)) + sin(cWorld.y * 0.057 + 1.3)) * (0.4 + 0.6 * (1.0 - canopyShade(cWorld, 2.0))) * (1.0 - canopyAt(cWorld).x)",
  // Pebbles gather on stream banks and lightly everywhere else.
  pebbles: "max(smoothstep(0.02, 0.4, cov.a) * (1.0 - smoothstep(0.75, 0.95, cov.a)), 0.06)",
};

/** Tuft of three splayed quads; v = 1 at the root. */
function tuftGeometry(w: number, h: number, splay: number, quads = 3) {
  const g = new THREE.BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (let k = 0; k < quads; k++) {
    const a = (k / quads) * Math.PI * 2;
    const ox = Math.cos(a);
    const oz = Math.sin(a);
    const tx = -oz * w;
    const tz = ox * w;
    const lx = ox * splay;
    const lz = oz * splay;
    const base = pos.length / 3;
    pos.push(-tx + ox * 0.1, 0, -tz + oz * 0.1, tx + ox * 0.1, 0, tz + oz * 0.1, tx + lx, h, tz + lz, -tx + lx, h, -tz + lz);
    uv.push(0, 1, 1, 1, 1, 0, 0, 0);
    for (let q = 0; q < 4; q++) nor.push(ox * 0.25, 1, oz * 0.25);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Collects quads for the plants below. */
function quads() {
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  return {
    pos, uv, nor, idx,
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      g.setIndex(idx);
      return g;
    },
  };
}

/**
 * A sword fern: a vase of long narrow fronds. Each climbs steeply out of the
 * crown, arches over and hangs at the tip, no two to the same height.
 */
export function fernGeometry(fronds = 10, segs = 4) {
  const q = quads();
  const rng = createRng(5);
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + rng.gauss() * 0.22;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    // The young fronds in the middle stand; the old ones outside lie down.
    const inner = f % 3 === 0 ? 1 : 0;
    const side = new THREE.Vector3(-dir.z, rng.gauss() * 0.22, dir.x).normalize();
    const step = (rng.range(1.15, 1.45) * (inner ? 0.86 : 1)) / segs;
    let pitch = inner ? rng.range(1.25, 1.42) : rng.range(0.85, 1.15);
    const fall = (inner ? rng.range(1.2, 1.6) : rng.range(1.5, 1.95)) / segs;
    const p = dir.clone().multiplyScalar(0.05);
    const base = q.pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const n = new THREE.Vector3(-dir.x * Math.sin(pitch), Math.cos(pitch), -dir.z * Math.sin(pitch)).multiplyScalar(0.6).add(new THREE.Vector3(dir.x * 0.3, 0.8, dir.z * 0.3)).normalize();
      for (const sgn of [-1, 1]) {
        q.pos.push(p.x + side.x * sgn * 0.17, p.y + side.y * sgn * 0.17, p.z + side.z * sgn * 0.17);
        q.uv.push(sgn < 0 ? 0 : 1, 1 - t);
        q.nor.push(n.x, n.y, n.z);
      }
      p.addScaledVector(dir, Math.cos(pitch) * step).y += Math.sin(pitch) * step;
      pitch -= fall;
      if (s < segs) {
        const i = base + s * 2;
        q.idx.push(i, i + 1, i + 3, i, i + 3, i + 2);
      }
    }
  }
  return q.geometry();
}

/**
 * A vine maple or hazel, waist to head high: a few thin stems leaning out of
 * one root, carrying loose tiers of leaves held flat to the light.
 */
function saplingGeometry() {
  const q = quads();
  const rng = createRng(23);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + rng.gauss() * 0.4;
    const lean = rng.range(0.18, 0.55);
    for (let t = 0; t < 6; t++) {
      const h = 0.2 + (t / 5) * rng.range(0.62, 0.95);
      const out = lean * h * (0.7 + 0.5 * h);
      const c = new THREE.Vector3(Math.cos(a) * out, h, Math.sin(a) * out).add(new THREE.Vector3(rng.gauss() * 0.09, 0, rng.gauss() * 0.09));
      const n = new THREE.Vector3(rng.gauss() * 0.5, 0.8, rng.gauss() * 0.5).addScaledVector(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), 0.35).normalize();
      const u = new THREE.Vector3(1, 0, 0).cross(n).normalize().applyAxisAngle(n, rng.range(0, 6.28));
      const v = n.clone().cross(u);
      const r = rng.range(0.15, 0.23) * (1.15 - 0.4 * h);
      const cell = rng.int(0, 3);
      const base = q.pos.length / 3;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        q.pos.push(c.x + (u.x * sx + v.x * sy) * r, c.y + (u.y * sx + v.y * sy) * r, c.z + (u.z * sx + v.z * sy) * r);
        q.uv.push(((cell % 2) + 0.5 + sx * 0.49) / 2, (Math.floor(cell / 2) + 0.5 + sy * 0.49) / 2);
        q.nor.push(n.x * 0.5, 0.5 + n.y * 0.5, n.z * 0.5);
      }
      q.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return q.geometry();
}

/** A small irregular stone. */
function pebbleGeometry() {
  const g = new THREE.IcosahedronGeometry(0.5, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  const rng = createRng(19);
  const bumps = Array.from({ length: p.count }, () => 0.8 + rng.next() * 0.35);
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const key = Math.abs(Math.round(v.x * 97 + v.y * 31 + v.z * 13)) % p.count;
    v.multiplyScalar(bumps[key]);
    v.y *= 0.55;
    p.setXYZ(i, v.x, v.y + 0.15, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function coverMaterial(map: THREE.Texture | null, color: string, opts: { alpha?: boolean; roughness?: number } = {}) {
  return new THREE.MeshStandardMaterial({
    // null, not undefined: three warns on undefined parameters.
    map,
    color: new THREE.Color(color),
    alphaTest: opts.alpha === false ? 0 : 0.5,
    side: opts.alpha === false ? THREE.FrontSide : THREE.DoubleSide,
    roughness: opts.roughness ?? 0.9,
    metalness: 0,
    envMapIntensity: 0.4,
  });
}

function CoverLayer({ spec }: { spec: LayerSpec }) {
  const isTouch = useTerritoryStore((s) => s.isTouch);
  const lowPower = useTerritoryStore((s) => s.lowPower);
  const maps = getWorldMaps(isTouch);
  const biome = BIOMES[useBiomeStore((s) => s.biome)];
  const count = Math.round(spec.count * (isTouch ? 0.38 : 1) * (lowPower ? 0.5 : 1) * biome.cover[spec.channel]);
  const understory = biome.understory ?? 0;
  const size = spec.size * (isTouch ? 0.78 : 1);

  const { mesh, center } = useMemo(() => {
    const base = spec.geometry();
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    for (const [k, v] of Object.entries(base.attributes)) geo.setAttribute(k, v);
    const seeds = new Float32Array(count * 4);
    const rng = createRng(count * 7 + spec.channel.length);
    for (let i = 0; i < count; i++) {
      seeds[i * 4] = rng.next() * size;
      seeds[i * 4 + 1] = rng.next() * size;
      seeds[i * 4 + 2] = rng.next();
      seeds[i * 4 + 3] = rng.next();
    }
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
    geo.instanceCount = count;

    const material = spec.material();
    if (spec.channel === "grass") {
      material.alphaTest = 0.34;
      material.alphaToCoverage = !isTouch;
    }
    const center = { value: new THREE.Vector3() };
    const uniforms = {
      ...worldMapUniforms(maps),
      ...canopyUniforms,
      uSeasons: floraGlobals.uSeasons,
      uSunView: floraGlobals.uSunView,
      uUnderstory: { value: understory },
      uCenter: center,
      uSize: { value: size },
      uScale: { value: new THREE.Vector2(...spec.scale) },
      uStretch: { value: new THREE.Vector2(...spec.stretch) },
      uSink: { value: spec.sink },
      uWindAmt: { value: spec.wind },
      uTime: floraGlobals.uTime,
      uWind: floraGlobals.uWind,
      uGenStage: GENESIS_STAGE[spec.channel],
      uGenBloom: genesisUniforms.uGenBloom,
      uGenOrigin: genesisUniforms.uGenOrigin,
    };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          /* glsl */ `#include <common>
          ${WORLD_MAP_GLSL}
          uniform float uUnderstory; uniform vec3 uCenter; uniform float uSize; uniform vec2 uScale; uniform vec2 uStretch;
          uniform float uSink; uniform float uWindAmt; uniform float uTime; uniform vec3 uWind;
          uniform float uGenStage; uniform float uGenBloom; uniform vec2 uGenOrigin;
          ${GEN_GROW_GLSL}
          ${CANOPY_GLSL}
          attribute vec4 aSeed;
          varying float vRand; varying float vH; varying vec2 vShelter;`,
        )
        .replace(
          "#include <beginnormal_vertex>",
          /* glsl */ `
          vec2 cWorld = aSeed.xy + uSize * floor((uCenter.xz - aSeed.xy) / uSize + 0.5);
          // Tiny jitter keeps rows from lining up between the wrap and the map.
          cWorld += (vec2(fract(aSeed.z * 91.7), fract(aSeed.w * 53.3)) - 0.5) * 0.6;
          vec4 cov = worldCover(cWorld);
          float density = ${CHANNEL_EXPR[spec.channel]};
          // Shelter and wear vary by patch, fixed in world space even as the grid wraps.
          ${spec.channel === "grass" ? `
          float pocket = sin(dot(cWorld,vec2(.29,.18)) + 2.0*sin(cWorld.y*.51))
            + sin(dot(cWorld,vec2(.67,-.27))) * .5;
          density *= 0.42 + 0.58*smoothstep(-1.4,0.08,pocket);` : ""}
          float keep = step(aSeed.z, density);
          vec2 rel = abs(cWorld - uCenter.xz) / (0.5 * uSize);
          float edge = 1.0 - smoothstep(0.72, 1.0, max(rel.x, rel.y));
          ${spec.channel === "saplings" ? "// Not in the viewer's face.\n          edge *= smoothstep(5.0, 11.0, distance(cWorld, cameraPosition.xz));" : ""}
          float s = mix(uScale.x, uScale.y, aSeed.w) * keep * edge * (0.65 + 0.35 * density);
          // Genesis: each plant springs up in its turn, spreading out from the first glade.
          s *= genGrow(uGenStage, clamp(distance(cWorld, uGenOrigin) / 170.0, 0.0, 1.0) * 0.6 + fract(aSeed.w * 37.7 + aSeed.z * 11.3) * 0.4, 1.5);
          ${spec.channel === "grass" ? "s *= 0.86 + 0.22*pocket;" : ""}
          float ang = aSeed.w * 6.2831 + aSeed.z * 17.0;
          mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
          vShelter = vec2(canopyAt(cWorld).x, canopyShade(cWorld, 1.5));
          vRand = ${spec.channel === "grass" ? "fract(aSeed.w*13.4) + 0.18*pocket" : "aSeed.w"};
          vec3 objectNormal = vec3(normal);
          objectNormal.xz = rot * objectNormal.xz;
          #ifdef USE_TANGENT
            vec3 objectTangent = vec3(tangent.xyz);
          #endif
          `,
        )
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `
          vec3 transformed = vec3(position);
          vH = position.y;
          transformed.y *= mix(uStretch.x, uStretch.y, fract(aSeed.z * 13.1));
          transformed.xz = rot * transformed.xz;
          transformed *= s;
          {
            float ph = dot(cWorld, vec2(0.05, 0.04));
            float sw = sin(uTime * 1.6 + ph) * 0.6 + sin(uTime * 2.7 + ph * 1.7) * 0.25 + 0.35;
            transformed.xz += uWind.xz * sw * uWindAmt * transformed.y * transformed.y / max(s, 0.001);
          }
          transformed += vec3(cWorld.x, worldHeight(cWorld) - uSink, cWorld.y);
          ${spec.cells ? `#ifdef USE_MAP\n vMapUv.x = (vMapUv.x + floor(fract(aSeed.w * 7.3) * ${spec.cells}.0)) / ${spec.cells}.0;\n#endif` : ""}
          `,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying float vRand; varying float vH; varying vec2 vShelter; uniform vec3 uSeasons; uniform vec3 uSunView;`)
        .replace(
          "#include <lights_fragment_end>",
          `#include <lights_fragment_end>
          reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.66, 0.76, 0.56), vShelter.y) * (1.0 - 0.45 * vShelter.x);
          reflectedLight.directDiffuse *= mix(1.0, 0.5, vShelter.y * smoothstep(120.0, 210.0, length(vViewPosition)));
          ${spec.glow ? `// Thin leaves light up from behind, a yellower green than they are from the front.
          reflectedLight.directDiffuse *= vec3(1.0) + vec3(1.25, 1.3, 0.35) * ${spec.glow.toFixed(2)} * pow(saturate(dot(-normalize(vViewPosition), uSunView)), 3.0);` : ""}`,
        )
        .replace("#include <normal_fragment_begin>", UNFLIPPED_NORMAL)
        .replace(
          "vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;",
          "vec3 totalSpecular = (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * 0.25;",
        )
        .replace(
          "#include <map_fragment>",
          /* glsl */ `#include <map_fragment>
          diffuseColor.rgb *= 0.78 + 0.39 * vRand;
          ${spec.channel === "grass" ? "diffuseColor.rgb *= mix(vec3(.85,1.0,.98),vec3(1.70,1.24,.74),smoothstep(.4,1.2,vRand));" : ""}
          ${spec.channel === "pebbles" ? "" : "diffuseColor.rgb *= mix(0.44, 1.12, smoothstep(0.0, 0.8, vH));"}
          // Winter: bleached stalks with snow caught on them.
          {
            float dry = dot(diffuseColor.rgb, vec3(0.33));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.5, 1.2, 0.8) * dry, uSeasons.y * 0.75);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.76, 0.84), uSeasons.y * smoothstep(0.35, 1.0, vH + 0.3 * vRand) * 0.7);
          }`,
        );
    };
    material.customProgramCacheKey = () => `territory-cover-${spec.channel}-v6`;

    const m = new THREE.Mesh(geo, material);
    m.frustumCulled = false;
    m.receiveShadow = true;
    m.castShadow = false;
    m.raycast = () => undefined;
    return { mesh: m, center };
  }, [spec, maps, count, size, isTouch, understory]);

  useFrame(({ camera }) => {
    patchCenter(camera, size, center.value);
  });

  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}

const LAYERS: LayerSpec[] = [
  {
    channel: "grass",
    count: 150000,
    size: 270,
    geometry: () => tuftGeometry(0.68, 0.8, 0.29),
    material: () => coverMaterial(getGrassAtlas(), leafScan("grass") ? "#a3ac78" : "#76854f"),
    glow: 0.7,
    scale: [0.51, 1.16],
    stretch: [0.74, 1.42],
    sink: 0.05,
    wind: 0.35,
  },
  {
    channel: "ferns",
    count: 6400,
    size: 270,
    geometry: fernGeometry,
    glow: 1.5,
    material: () => coverMaterial(getFernAtlas(), leafScan("fern") ? "#727f58" : "#8c9d6a"),
    scale: [1.3, 2.9],
    stretch: [0.85, 1.2],
    sink: 0.1,
    wind: 0.08,
  },
  {
    channel: "saplings",
    count: 2600,
    size: 260,
    geometry: saplingGeometry,
    material: () => coverMaterial(getFoliageAtlas(), "#6f9440"),
    glow: 1.8,
    scale: [3.2, 8.5],
    stretch: [0.85, 1.35],
    sink: 0.1,
    wind: 0.03,
  },
  {
    channel: "flowers",
    count: 9000,
    size: 260,
    geometry: () => tuftGeometry(0.4, 0.8, 0.3),
    material: () => coverMaterial(getFlowerAtlas(), "#ffffff"),
    cells: 4,
    scale: [0.9, 1.5],
    stretch: [1.0, 1.4],
    sink: 0.05,
    wind: 0.3,
  },
  {
    channel: "pebbles",
    count: 7000,
    size: 220,
    geometry: pebbleGeometry,
    material: () => coverMaterial(null, "#8a847a", { alpha: false, roughness: 0.85 }),
    scale: [0.25, 1.1],
    stretch: [0.7, 1.2],
    sink: 0.12,
    wind: 0,
  },
];

export function GroundCover() {
  return (
    <group>
      {LAYERS.map((l) => (
        <CoverLayer key={l.channel} spec={l} />
      ))}
    </group>
  );
}
