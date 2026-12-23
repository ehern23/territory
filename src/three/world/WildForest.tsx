"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { seededRng } from "@/lib/random";
import { buildTreeGeometries, type TreeGeometries } from "../flora/treeMeshes";
import { getFoliageAtlas } from "../flora/foliageAtlas";
import type { BarkKind } from "../scans";
import { getNeedleAtlas } from "./atlases";
import { createBarkDepthMaterial, createBarkMaterial, createFoliageMaterial, createTreeUniforms, floraGlobals, type Capture, type LodFade } from "../flora/floraMaterials";
import { relief, RIDGE_LIGHT } from "./relief";
import { accountIds, accountPosition, fbm, groundCover, mountainFactor, terrainHeight, type GroundCover } from "../layout";
import { onLairCliff } from "../falcon/lair";
import { getAccountTree } from "../flora/accountTrees";
import { BIOMES, speciesIndex, type Biome } from "../biomes/biomes";
import { useBiomeStore } from "@/store/useBiomeStore";
import { skyUniforms } from "../sky/skyState";
import { installCanopy, type Standing } from "./canopyMap";
import { placeRocks } from "./Rocks";
import { setWildTrunks } from "./treeIndex";
import { GEN_FOREST_GLSL, genesisUniforms } from "../genesis/genesisState";

/**
 * The wild forest around the accounts: tens of thousands of trees of the
 * active biome's species (see biomes/biomes.ts), grown by the same
 * generators as the account trees.
 *
 * Near the camera each tree is real geometry with wind, shadows and
 * translucency. Farther out it is an impostor: the same tree captured at load
 * from eight angles into an atlas and drawn as a camera-facing card that
 * blends between the two nearest captures. The hand-off is a dithered
 * cross-fade, so trees never pop.
 */

const VIEWS = 8;
/** Account giants that shade the far canopy (the territory has eight glades). */
const GIANTS = 8;
const LOD: LodFade = { near: 150, far: 195 };
const LOD_TOUCH: LodFade = { near: 95, far: 130 };

interface TreeInstance {
  x: number;
  y: number;
  z: number;
  species: number;
  scale: number;
  yaw: number;
  tint: THREE.Color;
}

type Rng = ReturnType<typeof seededRng>;

function placeForest(dense: boolean, biome: Biome): TreeInstance[] {
  const rng = seededRng("wild-forest", dense ? 1 : 0);
  const sp = speciesIndex(biome);
  const spacing = dense ? 12.5 : 17;
  const out: TreeInstance[] = [];
  for (let gz = -1900; gz < 1500; gz += spacing) {
    for (let gx = -1700; gx < 1700; gx += spacing) {
      const x = gx + rng.gauss() * spacing * 0.45;
      const z = gz + rng.gauss() * spacing * 0.45;
      const r = Math.hypot(x, z + 80);
      if (r > 1750) continue;
      const c = groundCover(x, z);
      if (rng.next() > c.trees) continue;
      const mf = mountainFactor(x, z);
      const y = terrainHeight(x, z);
      out.push(makeTree(rng, biome, x, y, z, biome.pick({ rng, x, y, z, mf, open: c.open }, sp), mf, c));
    }
  }
  // Mountain slopes are seen face-on, so they need a denser stand to read as
  // forest rather than scattered trees: a second, offset pass of conifers.
  for (let gz = -1900 + spacing * 0.5; gz < 1500; gz += spacing) {
    for (let gx = -1700 + spacing * 0.5; gx < 1700; gx += spacing) {
      const x = gx + rng.gauss() * spacing * 0.4;
      const z = gz + rng.gauss() * spacing * 0.4;
      if (Math.hypot(x, z + 80) > 1750) continue;
      const mf = mountainFactor(x, z);
      if (mf < 0.2) continue;
      const c = groundCover(x, z);
      if (rng.next() > c.trees * smoothstep(mf, 0.2, 0.55)) continue;
      const y = terrainHeight(x, z);
      // Force the conifer branch of the biome's picker: these are slope stands.
      let species = biome.pick({ rng, x, y: Math.max(y, 400), z, mf: 1, open: 0 }, sp);
      if (biome.species[species].kind !== "conifer") species = biome.species.findIndex((s) => s.kind === "conifer");
      out.push(makeTree(rng, biome, x, y, z, species, mf, c));
    }
  }
  // Left out at the end, so every other tree keeps its place.
  return out.filter((t) => !onLairCliff(t.x, t.z) && !inGap(t.x, t.z));
}

/**
 * Where an old tree has come down and nothing tall has filled the hole yet:
 * windows a few trees wide that let the sun reach the floor. Only in the
 * valley; the slopes are read from afar as unbroken forest.
 */
export function inGap(x: number, z: number) {
  if (mountainFactor(x, z) > 0.25) return false;
  return fbm(x * 0.017 + 71, z * 0.017 - 37, 2) > 0.494;
}

function smoothstep(v: number, a: number, b: number) {
  const t = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function makeTree(rng: Rng, biome: Biome, x: number, y: number, z: number, species: number, mf: number, { open, ferns }: GroundCover): TreeInstance {
  const sp = biome.species[species];
  const maple = biome.species.findIndex((s) => s.name === "maple");
  // Low, wind-exposed stands break apart near the ridgeline. Sheltered
  // fern hollows carry taller blue-green crowns in groups. Both LODs share
  // this shape and tint. No additional RNG draws or density changes.
  const exposure = smoothstep(y, 130, 440);
  const shelter = ferns * (1 - exposure);
  const scale = rng.range(0.78, 1.28) * (1 - mf * 0.15) * (1 - exposure * 0.32 - open * 0.18 + shelter * 0.08);
  // Soil and water change the green from stand to stand: cool and deep in one
  // hollow, yellower on the next rise. A few hundred metres across.
  const stand = (fbm(x * 0.0055 + 41, z * 0.0055 - 23, 3) - 0.5) * 2;
  const own = rng.range(0, 1);
  const v = (0.8 + own * 0.3) * (1 + stand * 0.29 + 0.12 * exposure);
  // Each tree's own lean, from the same draw: another draw would move every tree planted after it.
  const warmth = stand * 0.26 - 0.12 * shelter + ((own * 97.31) % 1 - 0.5) * 0.14;
  const tint = new THREE.Color(sp.tint[0] * v * (1 + warmth), sp.tint[1] * v * (1 + warmth * 0.25), sp.tint[2] * v * (1 - warmth * 0.8));
  if (sp.kind === "broadleaf") {
    // A few copper beeches and warmer crowns break up the green. Kept dark:
    // bright autumn colour belongs to accounts that are cooling.
    if (species === maple && rng.chance(0.05)) tint.setRGB(0.95 * v, 0.6 * v, 0.6 * v);
    else if (rng.chance(0.08)) {
      const warm = rng.range(0.06, 0.18);
      tint.setRGB(tint.r * (1 + warm * 0.8), tint.g * (1 + warm * 0.2), tint.b * (1 - warm));
    }
  }
  tint.r *= 0.87;
  tint.g *= 0.92;
  tint.b *= 1.12 + 0.25 * shelter;
  return { x, y: y - 0.4, z, species, scale, yaw: rng.range(0, Math.PI * 2), tint };
}

/* ------------------------------------------------------------------------ */
/* Materials per species                                                     */
/* ------------------------------------------------------------------------ */

interface SpeciesAssets {
  deciduous:boolean;
  geometries: TreeGeometries;
  bark: THREE.Material;
  /** Shadow depth for the bark, swaying with it. */
  barkDepth: THREE.Material;
  foliage: { material: THREE.Material; depth: THREE.Material };
  /** Captures without LOD dithering. */
  capture: Record<Capture, { bark: THREE.Material; foliage: THREE.Material }>;
  /** Square capture extent and the bottom of the frame, in tree units. */
  frame: number;
  bottom: number;
  /** Trunk radius at the base, for walking collisions. */
  trunk: number;
}

function useSpeciesAssets(lod: LodFade, biome: Biome) {
  const assets = useMemo(() => {
    const uniforms = createTreeUniforms(0.86);
    const barkDepth = createBarkDepthMaterial(uniforms);
    const leaf = getFoliageAtlas();
    const needle = getNeedleAtlas();
    const laurel = getFoliageAtlas("laurel");
    // One bark pair per bark colour: the shared grey-brown, birch, pine.
    const barks = new Map<string, { lod: THREE.Material; albedo: THREE.Material; normal: THREE.Material }>();
    const barkFor = (kind: BarkKind = "oak", color = "#6e6253") => {
      let b = barks.get(kind + color);
      if (!b) {
        const moss = kind === "oak" ? 0.6 : 0.2;
        b = { lod: createBarkMaterial(kind, uniforms, { color, moss, lod }), albedo: createBarkMaterial(kind, uniforms, { color, moss, capture: "albedo" }), normal: createBarkMaterial(kind, uniforms, { color, moss, capture: "normal" }) };
        barks.set(kind + color, b);
      }
      return b;
    };
    // A plain alpha cut for the wild forest: the LOD hand-off to impostors is a
    // complementary screen-space dither, which only lines up without coverage.
    // The captures hold bare colour and normals: impostors are lit by the hour, like everything else.
    const foliageFor = (atlas: THREE.Texture | null, translucency: number) => {
      const plain = { translucency, alphaToCoverage: false };
      return {
        lod: createFoliageMaterial(atlas, uniforms, { ...plain, lod }),
        albedo: createFoliageMaterial(atlas, uniforms, { ...plain, sunlit: 0, capture: "albedo" }).material,
        normal: createFoliageMaterial(atlas, uniforms, { ...plain, sunlit: 0, capture: "normal" }).material,
      };
    };
    const kinds = { broad: foliageFor(leaf, 0.6), laurel: foliageFor(laurel, 0.55), needle: foliageFor(needle, 0.3) };
    return biome.species.map((sp): SpeciesAssets => {
      const shape = sp.shape();
      const geometries = buildTreeGeometries(shape, { lowDetail: true, cardScale: sp.needles ? 1.5 : 1.35 });
      const box = new THREE.Box3().setFromBufferAttribute(geometries.foliage.attributes.position as THREE.BufferAttribute);
      box.union(new THREE.Box3().setFromBufferAttribute(geometries.bark.attributes.position as THREE.BufferAttribute));
      let reach = 0;
      for (const g of [geometries.foliage, geometries.bark]) {
        const p = g.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i)));
      }
      const frame = Math.max(reach * 2, box.max.y - box.min.y) * 1.02;
      const needles = !!sp.needles;
      const foliage = kinds[needles ? "needle" : (sp.leaves ?? "broad")];
      const bark = barkFor(sp.barkKind, sp.bark);
      return {
        geometries,
        deciduous: !needles,
        bark: bark.lod,
        barkDepth,
        foliage: foliage.lod,
        capture: { albedo: { bark: bark.albedo, foliage: foliage.albedo }, normal: { bark: bark.normal, foliage: foliage.normal } },
        frame,
        bottom: box.min.y,
        trunk: shape.trunkRadius,
      };
    });
  }, [lod, biome]);
  // Free the old species' GPU geometry and programs when the forest changes
  // (switching biome on a phone otherwise only ever adds memory). Textures
  // are shared caches and stay.
  useEffect(
    () => () => {
      const materials = new Set<THREE.Material>();
      for (const a of assets) {
        a.geometries.bark.dispose();
        a.geometries.foliage.dispose();
        for (const m of [a.bark, a.barkDepth, a.foliage.material, a.foliage.depth, ...Object.values(a.capture).flatMap((c) => [c.bark, c.foliage])]) materials.add(m);
      }
      materials.forEach((m) => m.dispose());
    },
    [assets],
  );
  return assets;
}

/* ------------------------------------------------------------------------ */
/* Near field: real geometry                                                 */
/* ------------------------------------------------------------------------ */

const NEAR_CELL = 64;
const cellKey = (gx: number, gz: number) => (gx + 512) * 1024 + (gz + 512);

function NearForest({ trees, assets, lod, shadows }: { trees: TreeInstance[]; assets: SpeciesAssets[]; lod: LodFade; shadows: boolean }) {
  const capacity = 900;
  const meshes = useMemo(
    () =>
      assets.map((a) => {
        const bark = new THREE.InstancedMesh(a.geometries.bark, a.bark, capacity);
        const leaves = new THREE.InstancedMesh(a.geometries.foliage, a.foliage.material, capacity);
        leaves.customDepthMaterial = a.foliage.depth;
        bark.customDepthMaterial = a.barkDepth;
        for (const m of [bark, leaves]) {
          m.count = 0;
          m.castShadow = shadows;
          m.receiveShadow = true;
          m.frustumCulled = false;
          m.raycast = () => undefined;
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        }
        leaves.setColorAt(0, new THREE.Color(1, 1, 1));
        return { bark, leaves };
      }),
    [assets, shadows],
  );
  // Bucket the trees on a grid once, so finding the near ones touches a few
  // hundred trees instead of the whole forest (a scan of every tree used to
  // stall a frame each time the camera moved a few metres).
  const grid = useMemo(() => {
    const cells = new Map<number, TreeInstance[]>();
    for (const t of trees) {
      const key = cellKey(Math.floor(t.x / NEAR_CELL), Math.floor(t.z / NEAR_CELL));
      const list = cells.get(key);
      if (list) list.push(t);
      else cells.set(key, [t]);
    }
    return cells;
  }, [trees]);
  const counts = useMemo(() => new Array<number>(assets.length).fill(0), [assets]);
  const last = useRef(new THREE.Vector3(1e9, 0, 0));
  const tmp = useMemo(
    () => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }),
    [],
  );

  useFrame(({ camera }) => {
    if (camera.position.distanceToSquared(last.current) < 64) return;
    last.current.copy(camera.position);
    const r2 = lod.far * lod.far;
    counts.fill(0);
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    const gx0 = Math.floor((cx - lod.far) / NEAR_CELL);
    const gx1 = Math.floor((cx + lod.far) / NEAR_CELL);
    const gz0 = Math.floor((cz - lod.far) / NEAR_CELL);
    const gz1 = Math.floor((cz + lod.far) / NEAR_CELL);
    const place = (t: TreeInstance) => {
      const dx = t.x - cx;
      const dy = t.y - cy;
      const dz = t.z - cz;
      if (dx * dx + dy * dy + dz * dz > r2) return;
      const k = counts[t.species];
      if (k >= capacity) return;
      tmp.p.set(t.x, t.y, t.z);
      tmp.q.setFromAxisAngle(tmp.up, t.yaw);
      tmp.s.setScalar(t.scale);
      tmp.m.compose(tmp.p, tmp.q, tmp.s);
      const { bark, leaves } = meshes[t.species];
      bark.setMatrixAt(k, tmp.m);
      leaves.setMatrixAt(k, tmp.m);
      leaves.setColorAt(k, t.tint);
      counts[t.species] = k + 1;
    };
    for (let gz = gz0; gz <= gz1; gz++)
      for (let gx = gx0; gx <= gx1; gx++) {
        const cell = grid.get(cellKey(gx, gz));
        if (cell) for (const t of cell) place(t);
      }
    meshes.forEach(({ bark, leaves }, i) => {
      const n = counts[i];
      bark.count = n;
      leaves.count = n;
      // Upload only the instances in use, not the whole buffer.
      for (const attr of [bark.instanceMatrix, leaves.instanceMatrix, leaves.instanceColor]) {
        if (!attr) continue;
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, Math.max(1, n) * attr.itemSize);
        attr.needsUpdate = true;
      }
    });
  });

  useEffect(
    () => () => {
      meshes.forEach(({ bark, leaves }) => {
        bark.dispose();
        leaves.dispose();
      });
    },
    [meshes],
  );

  return (
    <>
      {meshes.map(({ bark, leaves }, i) => (
        <group key={i}>
          <primitive object={bark} />
          <primitive object={leaves} />
        </group>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------------ */
/* Far field: impostors                                                      */
/* ------------------------------------------------------------------------ */

function captureAtlas(gl: THREE.WebGLRenderer, assets: SpeciesAssets[], cell: number, msaa: boolean, what: Capture) {
  const W = VIEWS * cell;
  const H = assets.length * cell;
  const rt = new THREE.WebGLRenderTarget(W, H, {
    samples: msaa ? 4 : 0,
    colorSpace: what === "albedo" ? THREE.SRGBColorSpace : THREE.NoColorSpace,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  rt.texture.anisotropy = 4;

  const scene = new THREE.Scene();
  // One orthographic pass for the entire sheet. Every angle fits a square
  // by construction (the measured radial reach plus a gutter). Resolving MSAA
  // and regenerating a 4K mip chain per angle stalls the prologue on the GPU.
  const span = 48;
  const cam = new THREE.OrthographicCamera(0, VIEWS * span, assets.length * span, 0, 0.1, 400);
  cam.position.set(0, 0, 200);
  assets.forEach((a, row) => {
    const scale = span / a.frame;
    for (let v = 0; v < VIEWS; v++) {
      const tree = new THREE.Group();
      tree.add(new THREE.Mesh(a.geometries.bark, a.capture[what].bark), new THREE.Mesh(a.geometries.foliage, a.capture[what].foliage));
      tree.rotation.y = -(v / VIEWS) * Math.PI * 2;
      tree.scale.setScalar(scale);
      tree.position.set((v + 0.5) * span, row * span - a.bottom * scale, 0);
      scene.add(tree);
    }
  });
  const prev = {
    target: gl.getRenderTarget(),
    clear: gl.getClearColor(new THREE.Color()),
    alpha: gl.getClearAlpha(),
    autoClear: gl.autoClear,
    shadows: gl.shadowMap.enabled,
  };
  try {
    gl.shadowMap.enabled = false;
    gl.autoClear = true;
    gl.setClearColor(0x000000, 0);
    gl.setRenderTarget(rt);
    gl.render(scene, cam);
  } finally {
    gl.setRenderTarget(prev.target);
    gl.setClearColor(prev.clear, prev.alpha);
    gl.autoClear = prev.autoClear;
    gl.shadowMap.enabled = prev.shadows;
  }
  return rt;
}

const IMPOSTOR_VERT = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  attribute vec3 aPos;
  attribute float aSize;
  attribute float aSpecies;
  attribute float aYaw;
  attribute vec3 aTint;
  uniform float uViews;
  uniform float uSpeciesCount;
  uniform float uTime;
  uniform vec3 uWind;
  uniform vec3 uSun;
  uniform vec3 uRidgeSun;
  uniform vec3 uSeasons;
  attribute float aDeciduous;
  ${RIDGE_LIGHT}
  varying vec2 vUv0;
  varying vec2 vUv1;
  varying float vBlend;
  varying vec3 vTint;
  varying float vDist;
  varying vec3 vLightB;
  varying float vShadow;
  varying float vGrove;
  varying vec2 vCell;
  uniform vec2 uLod;
  uniform vec4 uGiant[GIANTS];
  ${GEN_FOREST_GLSL}
  void main() {
    vec3 toCam = cameraPosition - aPos;
    vDist = length(toCam);
    // Genesis: the same growth as the real tree this card stands for.
    float grow = genForestGrow(aPos.xz);
    // Inside the detailed range the real tree draws: emit no fragments at all.
    if (vDist < uLod.x || grow <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec2 d = normalize(toCam.xz);
    float ang = atan(d.x, d.y) - aYaw;
    float f = fract(ang / 6.2831853) * uViews;
    float i0 = floor(f);
    vBlend = f - i0;
    float i1 = mod(i0 + 1.0, uViews);
    vec2 cellUv = vec2(uv.x, uv.y);
    vUv0 = vec2((i0 + cellUv.x) / uViews, (aSpecies + cellUv.y) / uSpeciesCount);
    vUv1 = vec2((i1 + cellUv.x) / uViews, (aSpecies + cellUv.y) / uSpeciesCount);

    vec3 fwd = normalize(toCam);
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
    vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), cross(fwd, right), 0.35));
    vec3 wp = aPos + (right * position.x + up * position.y) * aSize * grow;
    float sway = sin(uTime * 0.9 + aPos.x * 0.05 + aPos.z * 0.03);
    wp.xz += uWind.xz * sway * position.y * position.y * 0.6;
    float grove = 0.5 + 0.5*sin(aPos.x*.042+sin(aPos.z*.028)*2.7+aYaw*.3);
    vTint = aTint * mix(vec3(1.),mix(vec3(3.9,.86,.31),vec3(5.5,.29,.14),grove),
                         uSeasons.x*aDeciduous*(.64+.36*grove));
    vTint *= mix(vec3(1.),vec3(1.32,1.3,.66),uSeasons.z*aDeciduous);
    vGrove = grove;
    vCell = cellUv;
    // The light in the card's own frame (right, up, toward the viewer), so the
    // fragment shader can shade the crown as the rounded volume it stands for.
    vLightB = vec3(dot(uSun, right), dot(uSun, up), dot(uSun, fwd));
    // The account giants throw long, soft shadows over the canopy. They are
    // far outside the shadow map from the overview, so each crown is treated
    // as a sphere and tested against the ray to the light.
    vec3 mid = aPos + vec3(0.0, aSize * 0.62, 0.0);
    float shadow = 0.0;
    for (int i = 0; i < GIANTS; i++) {
      vec3 toCrown = uGiant[i].xyz - mid;
      float along = dot(toCrown, uSun);
      float off = length(toCrown - uSun * along);
      float r = uGiant[i].w;
      shadow = max(shadow, (1.0 - smoothstep(r * 0.55, r * 1.25, off)) * smoothstep(r * 0.6, r * 1.6, along));
    }
    vShadow = max(shadow, 0.82 * (1.0 - ridgeLight(mid, uRidgeSun)));
    vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const IMPOSTOR_FRAG = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D uAtlas;
  uniform sampler2D uBumps;
  uniform vec3 uSeasons;
  uniform vec2 uAtlasSize;
  uniform vec2 uLod;
  uniform vec3 uShadeAmbient;
  uniform vec3 uShadeDirect;
  uniform vec3 uSunlitLeaf;
  varying vec2 vUv0;
  varying vec2 vUv1;
  varying float vBlend;
  varying vec3 vTint;
  varying float vDist;
  varying vec3 vLightB;
  varying float vShadow;
  varying float vGrove;
  varying vec2 vCell;
  void main() {
    float fadeNear = 1.0 - smoothstep(uLod.x, uLod.y, vDist);
    #ifndef ALPHA_TO_COVERAGE
      float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (ign <= fadeNear) discard;
    #endif
    vec4 a = texture2D(uAtlas, vUv0);
    vec4 b = texture2D(uAtlas, vUv1);
    vec4 c = mix(a, b, vBlend);
    float coverage = c.a;
    // Filtering reaches into the neighbouring cell at a card's rim (the trunk
    // of the species above drew a dark dash over every distant treetop).
    vec2 rim = min(vCell, 1.0 - vCell);
    c.a *= smoothstep(0.0, 0.035, min(rim.x, rim.y));
    vec2 tc = vUv0 * uAtlasSize;
    float lod = max(0.0, 0.5 * log2(max(dot(dFdx(tc), dFdx(tc)), dot(dFdy(tc), dFdy(tc)))));
    c.a *= 1.0 + min(lod, 4.5) * 0.25;
    #ifdef ALPHA_TO_COVERAGE
      // Antialiased silhouettes: a one-pixel coverage ramp around the cut.
      float alpha = clamp((c.a - 0.5) / max(fwidth(c.a), 0.0001) + 0.5, 0.0, 1.0) * (1.0 - fadeNear);
      if (alpha <= 0.0) discard;
    #else
      if (c.a < 0.5) discard;
      float alpha = 1.0;
    #endif
    // The atlas holds bare colour and, beside it, the normals the tree really
    // had: each mass of leaves catches the light on its own side and falls
    // into shade on the other, at any hour. A rounder normal is blended in so
    // the crown still reads as one volume.
    // Both sheets were cleared to nothing, so an edge texel is a leaf diluted
    // by its coverage: divide that back out or every crown gets a dark outline.
    vec4 nb = mix(texture2D(uBumps, vUv0), texture2D(uBumps, vUv1), vBlend);
    vec3 bump = nb.xyz / max(nb.a, 0.04) * 2.0 - 1.0;
    vec3 leaf = c.rgb / max(coverage, 0.04);
    vec2 p = vec2(vCell.x - 0.5, vCell.y - 0.58) * vec2(2.3, 2.1);
    vec3 dome = normalize(vec3(p, sqrt(max(0.08, 1.0 - dot(p, p)))));
    vec3 n = normalize(bump * 0.8 + dome * 0.35);
    vec3 L = normalize(vLightB);
    float direct = clamp(dot(n, L) * 0.86 + 0.14, 0.0, 1.0);
    direct *= mix(0.16, 1.0, smoothstep(0.06, 0.5, vCell.y)) * (1.0 - 0.9 * vShadow);
    // Open sky from above, light off the neighbouring crowns from below.
    float skyFill = (0.62 + 0.38 * n.y) * (0.6 + 0.62 * vCell.y);
    vec3 albedo = leaf * vTint;
    float snow = uSeasons.y * smoothstep(-0.25, 0.55, n.y + 0.35 * (vCell.y - 0.5)) * (0.3 + 0.5 * vGrove);
    albedo = mix(albedo, vec3(0.62, 0.68, 0.76) * (0.62 + 1.7 * dot(leaf, vec3(0.33))), snow);
    vec3 col = albedo * (uShadeAmbient * skyFill * vec3(1.62, 1.7, 1.55) + uShadeDirect * mix(uSunlitLeaf, vec3(1.0), snow) * direct * 2.1);
    // Light that comes through the thin edge of a crown standing against the sun.
    float through = pow(clamp(0.5 - 0.5 * L.z, 0.0, 1.0), 3.0) * smoothstep(0.2, 0.95, dot(p, p)) * smoothstep(0.25, 0.5, vCell.y) * (1.0 - vShadow);
    col += albedo * uShadeDirect * uSunlitLeaf * through * 1.1 * (1.0 - snow);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function ImpostorField({ trees, assets, lod }: { trees: TreeInstance[]; assets: SpeciesAssets[]; lod: LodFade }) {
  const gl = useThree((s) => s.gl);
  const isTouch = useTerritoryStore((s) => s.isTouch);
  const [mesh, setMesh] = useState<THREE.Mesh | null>(null);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    const refresh = () => setGeneration((n) => n + 1);
    gl.domElement.addEventListener("webglcontextrestored", refresh);
    return () => gl.domElement.removeEventListener("webglcontextrestored", refresh);
  }, [gl]);
  // Crown spheres of the account giants (centre, radius), for their shadows.
  const giants = useMemo(() => Array.from({ length: GIANTS }, () => new THREE.Vector4(0, -1e5, 0, 1)), []);
  useFrame(() => {
    const ids = accountIds();
    for (let i = 0; i < GIANTS; i++) {
      const model = i < ids.length ? getAccountTree(ids[i]) : null;
      if (!model) {
        giants[i].set(0, -1e5, 0, 1);
        continue;
      }
      const base = accountPosition(ids[i]);
      const { crownTop, crownRadii } = model.shape;
      const r = Math.max(crownRadii.x, crownRadii.z);
      giants[i].set(base.x, base.y + crownTop - r * 0.8, base.z, r * 0.9);
    }
  });

  useEffect(() => {
    // Keep the atlas within 4096 px on either side.
    const cell = Math.min(isTouch ? 256 : 512, Math.floor(4096 / Math.max(VIEWS, assets.length) / 32) * 32);
    const rt = captureAtlas(gl, assets, cell, !isTouch, "albedo");
    const bumps = captureAtlas(gl, assets, cell / 2, !isTouch, "normal");
    const quad = new THREE.PlaneGeometry(1, 1);
    quad.translate(0, 0.5, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute("position", quad.attributes.position);
    geo.setAttribute("uv", quad.attributes.uv);
    const n = trees.length;
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const species = new Float32Array(n);
    const yaw = new Float32Array(n);
    const tint = new Float32Array(n * 3);
    trees.forEach((t, i) => {
      const a = assets[t.species];
      pos[i * 3] = t.x;
      pos[i * 3 + 1] = t.y + a.bottom * t.scale;
      pos[i * 3 + 2] = t.z;
      size[i] = a.frame * t.scale;
      species[i] = t.species;
      yaw[i] = t.yaw;
      tint[i * 3] = t.tint.r;
      tint[i * 3 + 1] = t.tint.g;
      tint[i * 3 + 2] = t.tint.b;
    });
    geo.setAttribute("aPos", new THREE.InstancedBufferAttribute(pos, 3));
    geo.setAttribute("aSize", new THREE.InstancedBufferAttribute(size, 1));
    geo.setAttribute("aDeciduous",new THREE.InstancedBufferAttribute(Float32Array.from(trees,t=>assets[t.species].deciduous?1:0),1));
    geo.setAttribute("aSpecies", new THREE.InstancedBufferAttribute(species, 1));
    geo.setAttribute("aYaw", new THREE.InstancedBufferAttribute(yaw, 1));
    geo.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 3));
    geo.instanceCount = n;
    const material = new THREE.ShaderMaterial({
      vertexShader: IMPOSTOR_VERT,
      fragmentShader: IMPOSTOR_FRAG,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uAtlas: { value: rt.texture },
        uBumps: { value: bumps.texture },
        uAtlasSize: { value: new THREE.Vector2(rt.width, rt.height) },
        uViews: { value: VIEWS },
        uSpeciesCount: { value: assets.length },
        uLod: { value: new THREE.Vector2(lod.near, lod.far) },
        uTime: floraGlobals.uTime,
        uWind: floraGlobals.uWind,
        uSun: skyUniforms.uLightDir,
        uRelief: { value: relief(isTouch).texture },
        uRidgeSun: skyUniforms.uSunDir,
        uSeasons:floraGlobals.uSeasons,
        uShadeAmbient: skyUniforms.uShadeAmbient,
        uShadeDirect: skyUniforms.uShadeDirect,
        uSunlitLeaf: floraGlobals.uSunlitLeaf,
        uGiant: { value: giants },
        uGenForest: genesisUniforms.uGenForest,
      },
      defines: { GIANTS },
      fog: true,
    });
    const m = new THREE.Mesh(geo, material);
    m.frustumCulled = false;
    m.raycast = () => undefined;
    setMesh(m);
    return () => {
      rt.dispose();
      bumps.dispose();
      geo.dispose();
      material.dispose();
      quad.dispose();
    };
  }, [gl, assets, trees, isTouch, lod, giants, generation]);

  return mesh ? <primitive object={mesh} /> : null;
}

export function WildForest() {
  const isTouch = useTerritoryStore((s) => s.isTouch);
  const biome = BIOMES[useBiomeStore((s) => s.biome)];
  const lod = isTouch ? LOD_TOUCH : LOD;
  const assets = useSpeciesAssets(lod, biome);
  const trees = useMemo(() => placeForest(!isTouch, biome), [isTouch, biome]);
  useEffect(() => setWildTrunks(trees.map((t) => ({ x: t.x, z: t.z, r: assets[t.species].trunk * t.scale }))), [trees, assets]);
  useEffect(() => {
    const standing: Standing[] = trees.map((t) => {
      const a = assets[t.species];
      const height = a.geometries.bark.boundingSphere!.radius * 1.75 * t.scale;
      return { x: t.x, z: t.z, r: a.trunk * t.scale * 1.15, height, crown: a.frame * 0.36 * t.scale };
    });
    for (const id of accountIds()) {
      const shape = getAccountTree(id)?.shape;
      if (!shape) continue;
      const p = accountPosition(id);
      standing.push({ x: p.x, z: p.z, r: shape.trunkRadius * 1.9 });
    }
    const m = new THREE.Vector3();
    const s = new THREE.Vector3();
    for (const { matrix } of placeRocks(isTouch ? 260 : 620).flat()) {
      m.setFromMatrixPosition(matrix);
      s.setFromMatrixScale(matrix);
      standing.push({ x: m.x, z: m.z, r: (s.x + s.z) * 0.42 });
    }
    return installCanopy(standing, isTouch);
  }, [trees, assets, isTouch]);
  return (
    <group>
      <NearForest trees={trees} assets={assets} lod={lod} shadows={!isTouch} />
      <ImpostorField trees={trees} assets={assets} lod={lod} />
    </group>
  );
}
