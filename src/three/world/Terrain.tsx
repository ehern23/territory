"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { relief, RIDGE_LIGHT } from "./relief";
import { skyUniforms } from "../sky/skyState";
import { WATERFALLS } from "../layout";
import { WORLD_MAP_GLSL, getWorldMaps, worldMapUniforms } from "./worldMaps";
import { getRockTextures } from "./rockTexture";
import { GROUND, groundScan } from "../scans";
import { FBM_PERIOD, getFbmTexture } from "./noiseTexture";
import { CANOPY_GLSL, canopyUniforms } from "./canopyMap";
import { floraGlobals } from "../flora/floraMaterials";
import { GEN_PLATE_GLSL, genesisUniforms } from "../genesis/genesisState";
import { genesis } from "../genesis/genesisState";

/**
 * One terrain mesh from the forest floor to the far ranges.
 *
 * The grid is warped with sinh so vertices are dense where people look (a few
 * metres apart in the forest) and coarse at the horizon. The surface colour
 * is decided in the shader from place: mossy forest floor, open meadow, wet
 * stream bed, forested mountain slopes, bare rock and snow.
 */

const FALLS = Math.max(1, Math.min(8, WATERFALLS.length));
/** Genesis (see three/genesis): the terrain arrives as plates, rises, burns, and greens. */
const GENESIS_PARS = /* glsl */ `
uniform vec4 uGenEarth;
uniform vec4 uGenLife;
uniform vec3 uGenSea;
varying vec2 vGenRest;
varying vec2 vGenPlate;
${GEN_PLATE_GLSL}
`;

const TERRAIN_PARS = /* glsl */ `
${WORLD_MAP_GLSL}
${GENESIS_PARS}
uniform vec3 uGenVolcano[3];
uniform vec2 uGenOrigin;
uniform float uGenTime;
uniform vec3 uSeasons;
#ifdef GROUND_SCANS
uniform mediump sampler2DArray uGround;
uniform mediump sampler2DArray uGroundN;
uniform float uGroundMean[${Object.keys(GROUND).length}];
#else
uniform sampler2D uRockColor;
uniform sampler2D uRockNormal;
#endif
float gRock;
float gWet;
vec2 gXZ; vec2 gFx; vec2 gFy;
${CANOPY_GLSL}
vec3 triWeights(vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0));
  // Drop the sides that barely show: most rock then needs one or two reads, not three.
  w = max(w / (w.x + w.y + w.z) - 0.07, 0.0);
  return w / (w.x + w.y + w.z);
}
// Every noise and rock fetch below takes explicit screen-space gradients, so
// whole blocks can sit behind branches (valley floor vs. mountain) without the
// seams that implicit derivatives give at a branch edge.
vec3 gPx; vec3 gPy;
#ifdef GROUND_SCANS
// The scanned cliff, projected from three sides. The domain is bent by slow
// noise first (see gBend), so the tile never lines up with itself.
vec3 gBend;
vec3 cliffAt(vec2 uv, vec2 dx, vec2 dy) { return textureGrad(uGround, vec3(uv, ${GROUND.cliff}.0), dx, dy).rgb / uGroundMean[${GROUND.cliff}]; }
vec3 triColor(vec3 q, vec3 n, float s) {
  vec3 w = triWeights(n);
  vec3 p = q + gBend;
  vec3 c = vec3(0.0);
  if (w.x > 0.0) c += cliffAt(p.zy * s, gPx.zy * s, gPy.zy * s) * w.x;
  if (w.y > 0.0) c += cliffAt(p.xz * s, gPx.xz * s, gPy.xz * s) * w.y;
  if (w.z > 0.0) c += cliffAt(p.xy * s, gPx.xy * s, gPy.xy * s) * w.z;
  return c;
}
vec3 cliffN(vec2 uv, vec2 dx, vec2 dy) {
  vec2 t = textureGrad(uGroundN, vec3(uv, ${GROUND.cliff}.0), dx, dy).xy * 2.0 - 1.0;
  return vec3(t.x, -t.y, sqrt(max(0.05, 1.0 - dot(t, t))));
}
vec3 triNormal(vec3 q, vec3 n, float s) {
  vec3 w = triWeights(n);
  vec3 p = q + gBend;
  vec3 sum = vec3(0.0);
  if (w.x > 0.0) { vec3 t = cliffN(p.zy * s, gPx.zy * s, gPy.zy * s); sum += vec3(t.xy + n.zy, abs(t.z) * n.x).zyx * w.x; }
  if (w.y > 0.0) { vec3 t = cliffN(p.xz * s, gPx.xz * s, gPy.xz * s); sum += vec3(t.xy + n.xz, abs(t.z) * n.y).xzy * w.y; }
  if (w.z > 0.0) { vec3 t = cliffN(p.xy * s, gPx.xy * s, gPy.xy * s); sum += vec3(t.xy + n.xy, abs(t.z) * n.z) * w.z; }
  return normalize(sum);
}
// One ground layer: colour relative to its own mean, and (normal xy, height).
// Two readings at offsets picked by slow noise, joined where they agree, so a
// four-metre scan can cover two kilometres of forest without a visible grid.
void groundLayer(float layer, float metres, float pick, bool wide, out vec3 colour, out vec3 nh) {
  vec2 uv = gXZ / metres;
  vec2 dx = gPx.xz / metres;
  vec2 dy = gPy.xz / metres;
  float k = pick * 9.0;
  float i = floor(k);
  vec3 a = vec3(uv + sin(vec2(3.1, 7.3) * i) * 4.0, layer);
  vec3 b = vec3(uv + sin(vec2(3.1, 7.3) * (i + 1.0)) * 4.0, layer);
  vec3 ca = textureGrad(uGround, a, dx, dy).rgb;
  nh = textureGrad(uGroundN, a, dx, dy).rgb;
  nh.xy = nh.xy * 2.0 - 1.0;
  colour = ca / uGroundMean[int(layer)];
  // Patchy layers never run far enough to show a repeat, and past a stone's
  // throw nobody can tell: one reading will do.
  if (!wide || fract(k) < 0.25) return;
  vec3 cb = textureGrad(uGround, b, dx, dy).rgb;
  float f = smoothstep(0.3, 0.7, fract(k) - 0.35 * (dot(ca - cb, vec3(1.0))));
  colour = mix(ca, cb, f) / uGroundMean[int(layer)];
}
vec3 gGroundN;
float gGroundAmt;
vec3 gGroundCol;
float gGroundH;
// Lay a layer over what is there. Its high points show through first, so
// leaves lie between stones and moss creeps up round them.
void lay(float layer, float metres, float pick, vec3 tint, float hue, float amount, bool wide) {
  if (amount < 0.004) return;
  vec3 c; vec3 nh;
  groundLayer(layer, metres, pick, wide, c, nh);
  float a = clamp((amount * 1.7 - 0.7 + (nh.z - gGroundH) * 0.75) * 2.2 + 0.4, 0.0, 1.0) * smoothstep(0.0, 0.12, amount);
  a = max(a, smoothstep(0.93, 1.0, amount));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  gGroundCol = mix(gGroundCol, mix(tint * l, c * dot(tint, vec3(0.2126, 0.7152, 0.0722)), hue), a);
  gGroundN = mix(gGroundN, vec3(nh.x, 0.0, -nh.y), a);
  gGroundH = mix(gGroundH, nh.z, a);
}
#else
vec3 triColor(vec3 p, vec3 n, float s) {
  vec3 w = triWeights(n);
  return textureGrad(uRockColor, p.zy * s, gPx.zy * s, gPy.zy * s).rgb * w.x
    + textureGrad(uRockColor, p.xz * s, gPx.xz * s, gPy.xz * s).rgb * w.y
    + textureGrad(uRockColor, p.xy * s, gPx.xy * s, gPy.xy * s).rgb * w.z;
}
// Whiteout-blended triplanar normal, in world space.
vec3 triNormal(vec3 p, vec3 n, float s) {
  vec3 w = triWeights(n);
  vec3 tx = textureGrad(uRockNormal, p.zy * s, gPx.zy * s, gPy.zy * s).xyz * 2.0 - 1.0;
  vec3 ty = textureGrad(uRockNormal, p.xz * s, gPx.xz * s, gPy.xz * s).xyz * 2.0 - 1.0;
  vec3 tz = textureGrad(uRockNormal, p.xy * s, gPx.xy * s, gPy.xy * s).xyz * 2.0 - 1.0;
  tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x);
  ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y);
  tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z);
  return normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
}
#endif
#define FALLS ${FALLS}
uniform vec3 uFallsTop[FALLS];
uniform vec3 uFallsBase[FALLS];
uniform float uFallsWidth[FALLS];
varying vec3 vWorld;
varying vec3 vWorldNormal;
varying float vRidgeLight;
// Fractal noise comes from a baked, tiling, mip-mapped texture. Summing five
// octaves of hashed noise per call, two dozen calls a pixel, was most of the
// frame on a high-density display; one fetch is the same field, filtered.
uniform sampler2D uFbm;
#define FBM_INV ${(1 / FBM_PERIOD).toFixed(6)}
/** fbm(xz * k + off). */
float fbm(float k, vec2 off) { return textureGrad(uFbm, (gXZ * k + off) * FBM_INV, gFx * k, gFy * k).r; }
`;

export function Terrain() {
  const isTouch = useTerritoryStore((s) => s.isTouch);
  const maps = getWorldMaps(isTouch);
  const field = relief(isTouch);
  const geometry = useMemo(() => {
    // Dense enough that the mountains read as rock faces, not facets.
    const { xs, heights, offsetZ } = field;
    const seg = xs.length - 1;
    const verts = (seg + 1) * (seg + 1);
    const pos = new Float32Array(verts * 3);
    const uv = new Float32Array(verts * 2);
    let k = 0;
    for (let j = 0; j <= seg; j++) {
      const z = xs[j] + offsetZ;
      for (let i = 0; i <= seg; i++) {
        const x = xs[i];
        pos[k * 3] = x;
        pos[k * 3 + 1] = heights[k];
        pos[k * 3 + 2] = z;
        uv[k * 2] = x / 6;
        uv[k * 2 + 1] = z / 6;
        k++;
      }
    }
    const idx = new Uint32Array(seg * seg * 6);
    let o = 0;
    for (let j = 0; j < seg; j++) {
      for (let i = 0; i < seg; i++) {
        const a = j * (seg + 1) + i;
        const b = a + 1;
        const c = a + seg + 1;
        const d = c + 1;
        idx[o++] = a;
        idx[o++] = c;
        idx[o++] = b;
        idx[o++] = b;
        idx[o++] = c;
        idx[o++] = d;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    // The same vertices, drawn as tiles so the GPU skips what is off screen.
    return splitGrid(g, seg, TILES);
  }, [field]);

  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.35,
    });
    const scan = groundScan();
    if (scan) m.defines = { STANDARD: "", GROUND_SCANS: "" };
    const uniforms = {
      ...worldMapUniforms(maps),
      uRelief: { value: field.texture },
      uRidgeSun: skyUniforms.uSunDir,
      uFbm: { value: getFbmTexture() },
      ...canopyUniforms,
      ...(scan
        ? { uGround: { value: scan.color }, uGroundN: { value: scan.normal }, uGroundMean: { value: scan.mean } }
        : { uRockColor: { value: getRockTextures().color }, uRockNormal: { value: getRockTextures().normal } }),
      uFallsTop: { value: Array.from({ length: FALLS }, (_, i) => WATERFALLS[i]?.top.clone() ?? new THREE.Vector3(0, -1e4, 0)) },
      uFallsBase: { value: Array.from({ length: FALLS }, (_, i) => WATERFALLS[i]?.base.clone() ?? new THREE.Vector3(1, -1e4, 0)) },
      uFallsWidth: { value: Array.from({ length: FALLS }, (_, i) => WATERFALLS[i]?.width ?? 0) },
      uGenEarth: genesisUniforms.uGenEarth,
      uGenLife: genesisUniforms.uGenLife,
      uGenVolcano: genesisUniforms.uGenVolcano,
      uGenOrigin: genesisUniforms.uGenOrigin,
      uGenSea: genesisUniforms.uGenSea,
      uGenTime: floraGlobals.uTime,
      uSeasons:floraGlobals.uSeasons,
    };
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vWorld;\nvarying vec3 vWorldNormal;\nvarying float vRidgeLight;\nuniform vec3 uRidgeSun;\n${RIDGE_LIGHT}\n${GENESIS_PARS}`)
        .replace(
          "#include <beginnormal_vertex>",
          /* glsl */ `#include <beginnormal_vertex>
          float genRise = 1.0;
          vec2 genShift = vec2(0.0);
          vGenRest = position.xz;
          vGenPlate = vec2(0.0);
          if (uGenLife.w > 0.5) {
            vec2 pl = genPlate(position.xz);
            // A triangle whose corners sit on different plates is dropped (see the fragment shader).
            vGenPlate = vec2(pl.x, pl.x * pl.x);
            genShift = genPlateShift(pl.x, uGenEarth.x);
            // The ranges go up in turn round the ring, not all at once (genesisGroundY is the same in script).
            float turn = 0.5 + 0.5 * sin(atan(position.x, position.z + 120.0) * 2.0 + 0.7);
            float wait = turn * 0.55 + 0.45 * (0.5 + 0.5 * sin(position.x * 0.0043 + 1.0) * sin(position.z * 0.0037 + 2.0));
            float e = clamp(uGenEarth.y * 1.7 - wait * 0.7, 0.0, 1.0);
            genRise = e * e * (3.0 - 2.0 * e);
            objectNormal = normalize(mix(vec3(0.0, 1.0, 0.0), objectNormal, genRise));
          }
          vRidgeLight = mix(1.0, ridgeLight(position, uRidgeSun), genRise);`,
        )
        // Relief grows from a near-flat sea floor, and the whole block rises from below the sea.
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y = transformed.y * max(genRise, uGenLife.w > 0.5 ? 0.03 : 1.0) - uGenSea.x;\ntransformed.xz += genShift;")
        .replace(
          "#include <worldpos_vertex>",
          `#include <worldpos_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${TERRAIN_PARS}`)
        .replace(
          "#include <map_fragment>",
          /* glsl */ `
          gRock = 0.0;
          gWet = 0.0;
          #ifdef GROUND_SCANS
            gGroundN = vec3(0.0);
            gGroundAmt = 0.0;
            gGroundCol = vec3(0.0);
            gGroundH = 0.0;
          #endif
          if (uGenLife.w > 0.5 && uGenEarth.x < 1.0 && abs(vGenPlate.y - vGenPlate.x * vGenPlate.x) > 0.002) discard;
          {
            // The ground's own coordinates: the same as the world's, except while a plate is still travelling.
            vec2 xz = vGenRest;
            gXZ = xz;
            gFx = dFdx(xz) * FBM_INV;
            gFy = dFdy(xz) * FBM_INV;
            gPx = dFdx(vWorld);
            gPy = dFdy(vWorld);
            float h = vWorld.y;
            float slope = 1.0 - clamp(vWorldNormal.y, 0.0, 1.0);
            float dist = length(xz - vec2(0.0, -80.0));
            float inMap = 1.0 - smoothstep(1050.0, 1180.0, max(abs(xz.x), abs(xz.y + 0.0)));
            vec4 cov = worldCover(xz);
            // 0 on the valley floor, 1 on the ranges.
            float m = clamp(smoothstep(800.0, 1250.0, dist) + smoothstep(450.0, 900.0, -xz.y) * 0.8, 0.0, 1.0);
            float viewDist = length(vViewPosition);
            vec3 col = vec3(0.0);
            float nearDetail = 1.0;
            float farDetail = 1.0;

            // The basalt stage completely replaces these materials until
            // the first moss spreads. Keep derivatives outside this branch.
            bool surface = uGenLife.w < 0.5 || uGenLife.x > 0.0;
            if (surface && m < 0.999) {
              float lum = 0.25 + 0.5 * fbm(0.9, vec2(5.0));
              nearDetail = 0.6 + 0.9 * lum;
              // Forest floor: moss, leaf litter and needles.
              float patchN = fbm(0.035, vec2(0.0));
              vec3 moss = mix(vec3(0.26, 0.33, 0.13), vec3(0.36, 0.38, 0.17), patchN);
              vec3 litter = vec3(0.40, 0.31, 0.19);
              vec3 floorCol = mix(moss, litter, smoothstep(0.55, 0.75, fbm(0.021, vec2(7.0))) * 0.55);
              // Meadow grass where cover is open.
              vec3 meadow = mix(vec3(0.33, 0.46, 0.16), vec3(0.47, 0.52, 0.22), fbm(0.05, vec2(0.0)));
              col = mix(floorCol, meadow, smoothstep(0.55, 0.95, cov.r) * inMap);
              float bed = (1.0-smoothstep(0.15,0.65,cov.r)) * (1.0-m);
              float flecks = smoothstep(0.44,0.67,fbm(1.05,vec2(-3.0)) + (lum-0.4)*0.34);
              col = mix(col, mix(vec3(.135,.086,.049), litter, flecks), bed*0.88);
              col *= 0.82 + 0.31*patchN + 0.12*flecks;
              // Water's edge: silt and wet grass in patches, never one even band.
              float edge = cov.a * inMap;
              if (edge > 0.002) {
                vec3 edgeCol = mix(vec3(0.30, 0.27, 0.21), vec3(0.22, 0.29, 0.15), smoothstep(0.35, 0.7, fbm(0.06, vec2(3.0))));
                col = mix(col, edgeCol, edge * (0.5 + 0.5 * fbm(0.11, vec2(-2.0))));
              }
              #ifdef GROUND_SCANS
              if (viewDist < 460.0) {
                // Leaf litter over soil is the forest's own floor. Moss takes
                // the damp hollows, turf the open ground, and river stone the
                // bed and banks with silt between.
                float pick = fbm(0.012, vec2(17.0));
                float ragged = fbm(0.16, vec2(9.0)) - 0.48;
                float shade = canopyShade(xz, 2.0);
                float turf = clamp(smoothstep(0.5, 0.92, cov.r + ragged * 0.5) * (1.0 - 0.75 * shade), 0.0, 1.0) * inMap;
                float mossy = smoothstep(0.42, 0.66, patchN + ragged * 0.35 + 0.12 * shade) * (1.0 - 0.6 * turf);
                float bank = smoothstep(0.06, 0.5, edge + ragged * 0.55 * step(0.01, edge));
                float stony = bank * smoothstep(0.32, 0.62, fbm(0.045, vec2(2.0)) + 0.35 * edge);
                vec3 macro = mix(vec3(0.82), vec3(1.2), patchN) * (0.86 + 0.28 * fbm(0.0065, vec2(4.0)));
                lay(${GROUND.litter}.0, 4.2, pick, vec3(0.088, 0.062, 0.038), 0.35, 1.0, viewDist < 140.0);
                lay(${GROUND.moss}.0, 5.0, pick, vec3(0.066, 0.082, 0.026), 0.4, mossy * 0.85, false);
                lay(${GROUND.grass}.0, 3.6, pick, mix(vec3(0.072, 0.112, 0.03), vec3(0.13, 0.135, 0.045), fbm(0.05, vec2(0.0))), 0.45, turf, viewDist < 140.0);
                lay(${GROUND.mud}.0, 4.4, pick, vec3(0.06, 0.047, 0.034), 0.3, bank, false);
                lay(${GROUND.pebbles}.0, 3.0, pick, vec3(0.15, 0.142, 0.126), 0.8, stony, false);
                gGroundCol *= macro;
                // Stones and silt darken and shine where the river keeps them wet.
                gWet = smoothstep(0.12, 0.6, edge);
                gGroundCol *= 1.0 - 0.42 * gWet;
                gGroundAmt = (1.0 - m) * (1.0 - smoothstep(220.0, 460.0, viewDist));
              }
              #endif
            }

            // Beyond the forest: forested slopes, rock and snow.
            if (surface && m > 0.001) {
              float canopyN = fbm(0.06, vec2(0.0));
              vec3 canopy = mix(vec3(0.12, 0.2, 0.145), vec3(0.21, 0.31, 0.185), canopyN);
              canopy = mix(canopy, vec3(0.20, 0.24, 0.14), smoothstep(0.62, 0.8, fbm(0.013, vec2(3.0))));
              float treeline = 380.0 + (fbm(0.004, vec2(0.0)) - 0.5) * 140.0;
              // Slope comes from vertex normals, so its contours follow the mesh:
              // on the coarse far grid, rock met forest along straight facet
              // edges. Noise at two scales breaks the line up.
              float ragged = slope + (fbm(0.016, vec2(13.0)) - 0.48) * 0.34 + (fbm(0.07, vec2(5.0)) - 0.48) * 0.14;
              float rocky = clamp(smoothstep(0.3, 0.62, ragged) + smoothstep(treeline, treeline + 70.0, h), 0.0, 1.0);
              vec3 range = canopy;
              if (rocky > 0.002) {
                // Rock: banded strata, dark fissures down the fall line, lichen
                // and scrub clinging wherever the slope eases.
                // Tilt the strata and break their continuity across faults. A
                // height-only sine produced the same horizontal rings on every cliff.
                float strata = fbm(0.012, vec2(h * 0.031 + 31.0, 17.0));
                float bands = 0.5 + 0.5 * sin(dot(vWorld, vec3(0.058, 0.135, -0.024)) + fbm(0.006, vec2(0.0)) * 26.0);
                vec3 rock = mix(vec3(0.21, 0.24, 0.26), vec3(0.60, 0.59, 0.55), strata * 0.68 + bands * 0.085 + fbm(0.024, vec2(3.0)) * 0.19);
                rock = mix(rock, vec3(0.52, 0.47, 0.4), smoothstep(0.55, 0.8, fbm(0.017, vec2(11.0))) * 0.5);
                float fissure = smoothstep(0.55, 0.75, fbm(0.036, vec2(h * 0.002, h * 0.006)));
                // Exposed flutes narrow toward a summit and spill into pale fans.
                float channel = abs(fbm(0.017,vec2(h*0.003,0.0))-0.48);
                float gully = (1.0-smoothstep(0.012,0.087,channel))*smoothstep(0.18,0.58,slope);
                rock *= 1.0 - fissure * 0.42 - 0.25*gully;
                float talus = smoothstep(0.12,0.27,slope)*(1.0-smoothstep(0.27,0.54,slope));
                rock = mix(rock,vec3(0.52,0.49,0.455)*(0.66+0.72*fbm(0.19,vec2(1.0))),talus*(1.0-smoothstep(0.03,0.26,channel))*0.54);
                rock *= 0.78 + 0.4 * fbm(0.11, vec2(0.0));
                float lichen = smoothstep(0.58, 0.75, fbm(0.045, vec2(5.0))) * (1.0 - smoothstep(0.35, 0.6, slope));
                rock = mix(rock, vec3(0.42, 0.44, 0.3), lichen * 0.6);
                // Scrub and krummholz soften the edge between forest and rock.
                float scrub = smoothstep(0.45, 0.7, fbm(0.03, vec2(21.0))) * (1.0 - smoothstep(0.5, 0.7, slope)) * (1.0 - smoothstep(treeline + 60.0, treeline + 160.0, h));
                vec3 scrubCol = mix(vec3(0.2, 0.26, 0.13), vec3(0.32, 0.33, 0.18), fbm(0.08, vec2(0.0)));
                // Real rock surface: triplanar detail at two scales.
                vec3 rn = normalize(vWorldNormal);
                #ifdef GROUND_SCANS
                  gBend = vec3(fbm(0.0046, vec2(1.0, h * 0.004)), fbm(0.0039, vec2(23.0, h * 0.003)), fbm(0.0051, vec2(51.0, 7.0))) * 190.0;
                  vec3 tri = (triColor(vWorld, rn, 1.0 / 38.0) * 0.5 + triColor(vWorld, rn, 1.0 / 171.0) * 0.5) * 0.46;
                  strata = mix(strata, 0.5, 0.35);
                #else
                  vec3 tri = triColor(vWorld, rn, 1.0 / 22.0) * 0.6 + triColor(vWorld, rn, 1.0 / 97.0) * 0.4;
                #endif
                float triL = dot(tri, vec3(0.33));
                rock = rock * (0.34 + 1.42 * triL) * mix(vec3(1.0), tri / max(triL, 0.05), 0.35);
                // Broken silvery ledges and dark scree under the tree line.
                rock *= mix(0.46, 1.0, smoothstep(210.0, 460.0, h) + 0.22 * strata);
                range = mix(canopy, rock, rocky);
                range = mix(range, scrubCol, scrub * rocky * 0.75);
              }
              // Snow lingers on shaded benches and in gullies, but sloughs
              // off steep faces. Break up the edge like remnant late-summer snow.
              float snowLine = 540.0 - 325.0*uSeasons.y - 104.0*uSeasons.z + 64.0 * vWorldNormal.z + (fbm(0.006, vec2(2.0)) - 0.5) * 265.0
                + 72.0 * (fbm(0.054, vec2(0.5)) - 0.48);
              float snow = smoothstep(snowLine, snowLine + 41.0, h) * (1.0 - smoothstep(0.21, 0.55, ragged));
              range = mix(range, vec3(0.92, 0.94, 0.97), snow);
              col = mix(col, range, m);
              gRock = m * rocky;
              farDetail = 0.85 + 0.3 * fbm(0.31, vec2(0.0));
            }

            // The falls: dark, wet rock around each drop and its plunge pool.
            if (surface) {
              float wet = 0.0;
              for (int i = 0; i < FALLS; i++) {
                vec2 ab = uFallsBase[i].xz - uFallsTop[i].xz;
                float k = clamp(dot(xz - uFallsTop[i].xz, ab) / max(dot(ab, ab), 1.0), 0.0, 1.2);
                float dFalls = length(xz - (uFallsTop[i].xz + ab * k));
                float reach = 8.0 + uFallsWidth[i];
                wet = max(wet, (1.0 - smoothstep(reach, reach * 2.6, dFalls)) * smoothstep(-0.1, 0.1, k));
              }
              if (wet > 0.002) {
                vec3 wetRock = mix(vec3(0.17, 0.18, 0.17), vec3(0.3, 0.31, 0.27), fbm(0.12, vec2(0.0)));
                wetRock = mix(wetRock, vec3(0.2, 0.27, 0.14), smoothstep(0.55, 0.75, fbm(0.08, vec2(4.0))) * 0.6);
                col = mix(col, wetRock, wet * (0.55 + 0.45 * smoothstep(0.15, 0.4, slope)) * (1.0 - cov.a));
              }
            }

            if(uSeasons.y>0.001 && surface){
              float drift = smoothstep(0.24,0.56,fbm(0.066,vec2(8.0)) + h*0.0008);
              col=mix(col, vec3(0.83,0.87,0.92),drift*uSeasons.y*(1.0-smoothstep(0.22,0.62,slope))*(1.0-cov.a));
            }
            // Genesis: bare crust, then soil spreading from the volcanoes, then
            // the finished ground spreading from the first glade, in patches.
            if (uGenLife.w > 0.5) {
              float vd = 1e9;
              for (int i = 0; i < 3; i++) vd = min(vd, distance(xz, uGenVolcano[i].xz));
              float grain = fbm(0.09, vec2(4.0));
              float soilAmt = smoothstep(0.0, 0.22, uGenEarth.w * 1.5 - clamp(vd / 2600.0, 0.0, 1.0) * 0.9 - fbm(0.006, vec2(9.0)) * 0.35);
              float lifeAmt = smoothstep(0.0, 0.25, uGenLife.x * 1.6 - clamp(distance(xz, uGenOrigin) / 2400.0, 0.0, 1.0) * 0.9 - fbm(0.012, vec2(6.0)) * 0.45);
              if (lifeAmt < 0.999) {
                // New crust is basalt, fresh from the sea floor: dark grey, rusting in patches where it weathers.
                vec3 crust = mix(vec3(0.082, 0.09, 0.11), vec3(0.232, 0.20, 0.18), fbm(0.021, vec2(5.0))) * (0.82 + 0.36 * grain);
                crust = mix(crust, vec3(0.34, 0.22, 0.15), smoothstep(0.6, 0.8, fbm(0.011, vec2(8.0))) * 0.45);
                vec3 soil = mix(vec3(0.13, 0.1, 0.08), vec3(0.25, 0.18, 0.12), fbm(0.03, vec2(2.0))) * (0.8 + 0.4 * grain);
                col = mix(mix(crust, soil, soilAmt), col, lifeAmt);
              }
              float heat = uGenEarth.z;
              float erupt = uGenLife.y;
              if (heat > 0.003 || erupt > 0.003) {
                // Molten rock: along the plate seams, in fissures up the new ranges, and down the volcanoes.
                // The plate boundary is wide under water. Once it breaks
                // through, keep lava inside the torn centre of the seam.
                float exposed = smoothstep(-8.0, 30.0, h);
                float width = mix(58.0, 17.0, exposed);
                float seam = 1.0 - smoothstep(1.2, width, genPlate(xz).y + (grain - 0.5) * 12.0);
                float pulse = smoothstep(0.3, 0.75, fbm(0.03, vec2(uGenTime * 0.6, 3.0)));
                float lavaAmt = seam * (0.35 + 0.65 * pulse) * heat;
                float faults = fbm(0.018, vec2(0.0, h * 0.004));
                lavaAmt += smoothstep(0.68, 0.8, faults) * (0.27 + 0.63 * pulse) * m * heat * exposed;
                if (erupt > 0.003) {
                  float reach = 85.0 + 520.0 * uGenLife.z;
                  for (int i = 0; i < 3; i++) {
                    vec2 dv = xz - uGenVolcano[i].xz;
                    float d = length(dv);
                    float streak = smoothstep(0.62, 0.76, textureLod(uFbm, vec2(atan(dv.y, dv.x) * 0.55, d * 0.0016 - uGenTime * 0.05), 0.0).r);
                    lavaAmt += (streak * (1.0 - smoothstep(reach * 0.5, reach, d)) + exp(-d / 38.0) * 1.34) * erupt;
                  }
                }
                lavaAmt = clamp(lavaAmt, 0.0, 1.6);
                col = mix(col, vec3(0.07, 0.06, 0.06), clamp(lavaAmt * 1.5, 0.0, 1.0) * 0.8);
                totalEmissiveRadiance += mix(vec3(1.0, 0.06, 0.003), vec3(1.0, 0.43, 0.055), smoothstep(0.32, 1.35, lavaAmt)) * lavaAmt * (1.8 + 1.8 * lavaAmt);
              }
            }

            // Palette above is authored in sRGB; lighting works in linear.
            col = pow(col, vec3(2.2));
            diffuseColor.rgb = col * mix(nearDetail, farDetail, m);
            #ifdef GROUND_SCANS
              // Snow, falls and the genesis stages painted over the plain
              // colour still win: only the bare valley floor takes the scan.
              float cover = 1.0 - uSeasons.y * smoothstep(0.24, 0.56, fbm(0.066, vec2(8.0)) + h * 0.0008) * (1.0 - smoothstep(0.22, 0.62, slope)) * (1.0 - cov.a);
              cover *= uGenLife.w > 0.5 ? smoothstep(0.85, 1.0, uGenLife.x) : 1.0;
              gGroundAmt *= cover;
              diffuseColor.rgb = mix(diffuseColor.rgb, gGroundCol, gGroundAmt);
            #endif
          }
          `,
        )
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.34, gWet * 0.85);")
        .replace(
          "#include <lights_fragment_end>",
          `#include <lights_fragment_end>
          // Ridge occlusion removes direct sunlight while preserving sky fill and molten emission.
          reflectedLight.directDiffuse *= mix(0.24, 1.0, vRidgeLight);
          reflectedLight.directSpecular *= vRidgeLight;
          // Under trees: less sky, tinted by the leaves it came through, and a
          // dark skirt where each trunk and boulder meets the soil. Past the
          // shadow map the closed canopy also keeps the sun off the floor.
          {
            float overhead = canopyShade(vGenRest, 1.5);
            float contact = canopyAt(vGenRest).x;
            reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.62, 0.72, 0.52), overhead) * (1.0 - 0.62 * contact);
            reflectedLight.directDiffuse *= (1.0 - 0.4 * contact) * mix(1.0, 0.4, overhead * smoothstep(120.0, 210.0, length(vViewPosition)));
          }`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          /* glsl */ `
          #include <normal_fragment_maps>
          #ifdef GROUND_SCANS
          if (gGroundAmt > 0.01) {
            vec3 gw = normalize(normalize(vWorldNormal) + gGroundN * 1.15 * gGroundAmt * (1.0 - smoothstep(60.0, 260.0, length(vViewPosition))));
            normal = normalize((viewMatrix * vec4(gw, 0.0)).xyz);
          }
          #endif
          if (gRock > 0.01) {
            vec3 nW = triNormal(vWorld, normalize(vWorldNormal), 1.0 / ${groundScan() ? "38.0" : "22.0"});
            vec3 nV = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
            normal = normalize(mix(normal, nV, clamp(gRock, 0.0, 1.0) * 0.9));
          }
          `,
        );
    };
    m.customProgramCacheKey = () => `territory-terrain-v18${scan ? "" : "-plain"}`;
    return m;
  }, [maps, field]);

  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => geometry.forEach((g) => g.dispose()), [geometry]);

  // While the genesis plates travel a tile is nowhere near its bounds, so it
  // is drawn regardless; once they lock, the ground is inside them again.
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const cull = !genesis.running || genesis.frame.plates >= 1;
    const g = group.current;
    if (g && g.children[0] && g.children[0].frustumCulled !== cull) for (const m of g.children) m.frustumCulled = cull;
  });
  return (
    <group ref={group}>
      {geometry.map((g, i) => (
        <mesh key={i} geometry={g} material={material} renderOrder={1} receiveShadow raycast={() => undefined} />
      ))}
    </group>
  );
}

/** Terrain tiles per side. */
const TILES = 4;

/**
 * Split an indexed (seg × seg) grid into tiles × tiles geometries that share
 * the grid's vertex buffers (uploaded once) and differ only in their index
 * range and bounds, so each tile can be frustum-culled on its own.
 */
function splitGrid(grid: THREE.BufferGeometry, seg: number, tiles: number): THREE.BufferGeometry[] {
  const pos = grid.attributes.position as THREE.BufferAttribute;
  const edges = Array.from({ length: tiles + 1 }, (_, t) => Math.round((t * seg) / tiles));
  const out: THREE.BufferGeometry[] = [];
  const v = new THREE.Vector3();
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const [i0, i1, j0, j1] = [edges[tx], edges[tx + 1], edges[ty], edges[ty + 1]];
      const idx = new Uint32Array((i1 - i0) * (j1 - j0) * 6);
      const box = new THREE.Box3();
      let o = 0;
      for (let j = j0; j < j1; j++) {
        for (let i = i0; i < i1; i++) {
          const a = j * (seg + 1) + i;
          const b = a + 1;
          const c = a + seg + 1;
          const d = c + 1;
          idx[o++] = a;
          idx[o++] = c;
          idx[o++] = b;
          idx[o++] = b;
          idx[o++] = c;
          idx[o++] = d;
        }
      }
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) box.expandByPoint(v.fromBufferAttribute(pos, j * (seg + 1) + i));
      const g = new THREE.BufferGeometry();
      for (const name of Object.keys(grid.attributes)) g.setAttribute(name, grid.attributes[name]);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.boundingBox = box;
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      out.push(g);
    }
  }
  return out;
}
