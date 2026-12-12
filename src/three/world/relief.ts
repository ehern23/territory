import * as THREE from "three";
import { terrainHeight } from "../layout";

/** The terrain and its lighting lookup use exactly the same warped grid. */
const EXTENT = 5200;
const WARP = 3.5;
const OFFSET_Z = -160;
const SCALE = EXTENT / Math.sinh(WARP);

export const segments = (lite: boolean) => lite ? 420 : 760;
export function gridAxis(seg: number) {
  return Float32Array.from({ length: seg + 1 }, (_, i) => SCALE * Math.sinh(WARP * (2 * i / seg - 1)));
}

export function sampleRelief(seg: number) {
  const xs = gridAxis(seg);
  const heights = new Float32Array(xs.length ** 2);
  let i = 0;
  for (const z of xs) for (const x of xs) heights[i++] = terrainHeight(x, Math.fround(z + OFFSET_Z));
  return heights;
}

// Predict each elevation from the one to its left. Small differences compress
// well even on steep slopes. The largest quantisation error is 1/64 metre.
export function packRelief(heights: Float32Array) {
  const packed = new Uint16Array(heights.length);
  let prev = 0;
  for (let i = 0; i < heights.length; i++) {
    const value = Math.round(heights[i] * 32) + 8192;
    if (!Number.isFinite(value) || value < 0 || value > 65535) throw new RangeError("Terrain outside packable range");
    packed[i] = value - prev;
    prev = value;
  }
  return packed;
}

export function unpackRelief(packed: Uint16Array) {
  const heights = new Float32Array(packed.length);
  let prev = 0;
  for (let i = 0; i < packed.length; i++) {
    prev = (prev + packed[i]) & 65535;
    heights[i] = (prev - 8192) / 32;
  }
  return heights;
}

const fields = new Map<number, ReturnType<typeof makeField>>();
function makeField(seg: number, heights: Float32Array) {
  const side = seg + 1;
  const texture = new THREE.DataTexture(Uint16Array.from(heights, THREE.DataUtils.toHalfFloat), side, side, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { heights, xs: gridAxis(seg), offsetZ: OFFSET_Z, texture };
}

export function installRelief(seg: number, heights: Float32Array) {
  if (heights.length !== (seg + 1) ** 2) throw new Error("Incomplete elevation grid");
  if (!fields.has(seg)) fields.set(seg, makeField(seg, heights));
}

export function relief(lite: boolean) {
  const seg = segments(lite);
  if (!fields.has(seg)) installRelief(seg, sampleRelief(seg));
  return fields.get(seg)!;
}

/** Estimate the solar horizon in the vertex stage, beyond the local shadow
 * camera. Expand the penumbra with distance so a far ridge casts soft shade.
 * Sample in metres, then invert the sinh warp and address texel centres. */
export const RIDGE_LIGHT = /* glsl */ `
uniform sampler2D uRelief;
float ridgeLight(vec3 origin, vec3 sun) {
  if (sun.y <= 0.0 || sun.y > 0.96) return 1.0;
  float side = float(textureSize(uRelief, 0).x);
  float horizontal = max(0.01, length(sun.xz));
  vec3 ray = sun / horizontal;
  float shade = 0.0;
  float reach = 32.0;
  for (int i = 0; i < 7; i++) {
    vec3 sampleAt = origin + ray * reach;
    vec2 q = (sampleAt.xz - vec2(0.0, ${OFFSET_Z.toFixed(1)})) / ${SCALE.toFixed(7)};
    vec2 cell = 0.5 + asinh(q) * ((side - 1.0) / (side * ${(2 * WARP).toFixed(1)}));
    float blocker = textureLod(uRelief, cell, 0.0).r - sampleAt.y;
    float width = 5.0 + reach * 0.105;
    shade = max(shade, smoothstep(-0.22 * width, width, blocker));
    reach *= 1.70;
  }
  return 1.0 - shade * (1.0 - smoothstep(0.82, 0.96, sun.y));
}
`;
