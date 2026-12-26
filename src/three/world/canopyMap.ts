import * as THREE from "three";
import { genesisUniforms } from "../genesis/genesisState";
import { MAP_HALF, terrainHeight } from "../layout";

/**
 * Where the wood stands, seen from above, over the same square as the world
 * maps: R is contact (1 against a trunk or boulder, gone a few metres out)
 * and G is the height of the crown overhead, in units of CANOPY_TOP metres.
 *
 * The shadow map only covers what is near the camera and has no notion of sky
 * light. This gives the ground, its plants and the water a cheap answer to
 * "what is above and beside me" anywhere on the map: grounding under trunks,
 * dim light beneath a closed canopy, and the treeline mirrored in a river.
 */

export const CANOPY_TOP = 64;

export interface Standing {
  x: number;
  z: number;
  /** Radius where it meets the ground. */
  r: number;
  /** Height and radius of its crown; none for a boulder. */
  height?: number;
  crown?: number;
}

const empty = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
empty.needsUpdate = true;

export const canopyUniforms = {
  uCanopy: { value: empty as THREE.DataTexture },
  /** The opening plants the forest late: until then nothing stands here to cast shade. */
  uCanopyGrown: genesisUniforms.uGenForest,
};

export function paintCanopy(items: Iterable<Standing>, size: number) {
  const data = new Uint8Array(size * size * 2);
  const scale = size / (2 * MAP_HALF);
  const splat = (cx: number, cz: number, reach: number, channel: number, value: (d: number) => number) => {
    const u = (cx + MAP_HALF) * scale - 0.5;
    const v = (cz + MAP_HALF) * scale - 0.5;
    const r = reach * scale;
    for (let j = Math.max(0, Math.ceil(v - r)); j <= Math.min(size - 1, v + r); j++) {
      for (let i = Math.max(0, Math.ceil(u - r)); i <= Math.min(size - 1, u + r); i++) {
        const d = Math.hypot(i - u, j - v) / scale;
        if (d >= reach) continue;
        const k = (j * size + i) * 2 + channel;
        data[k] = Math.max(data[k], Math.round(255 * Math.min(1, value(d))));
      }
    }
  };
  for (const { x, z, r, height, crown } of items) {
    const skirt = 1.4 + r * 1.5;
    splat(x, z, r + skirt, 0, (d) => (d <= r ? 1 : (1 - (d - r) / skirt) ** 2));
    if (height && crown) splat(x, z, crown, 1, (d) => (height / CANOPY_TOP) * (1 - (d / crown) ** 2) ** 0.4);
  }
  return data;
}

/** Replace the map; returns a cleanup that puts the empty one back. */
export function installCanopy(items: Iterable<Standing>, lite: boolean) {
  const size = lite ? 1024 : 2048;
  const tex = new THREE.DataTexture(paintCanopy(items, size), size, size, THREE.RGFormat);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  canopyUniforms.uCanopy.value = tex;
  return () => {
    if (canopyUniforms.uCanopy.value === tex) canopyUniforms.uCanopy.value = empty;
    tex.dispose();
  };
}

/** The lie of the land, coarsely, for passes that march through the air above it. */
let ground: THREE.DataTexture | null = null;
export function getGroundMap() {
  if (ground) return ground;
  const size = 256;
  const data = new Uint16Array(size * size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++)
      data[j * size + i] = THREE.DataUtils.toHalfFloat(terrainHeight(((i + 0.5) / size - 0.5) * 2 * MAP_HALF, ((j + 0.5) / size - 0.5) * 2 * MAP_HALF));
  ground = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.HalfFloatType);
  ground.minFilter = ground.magFilter = THREE.LinearFilter;
  ground.needsUpdate = true;
  return ground;
}

/** x: contact, y: canopy height in metres. Outside the map there is nothing overhead. */
export const CANOPY_GLSL = /* glsl */ `
uniform sampler2D uCanopy;
uniform float uCanopyGrown;
// It spreads outward from the valley with the trees themselves (genForestGrow).
float canopyGrown(vec2 xz) {
  if (uCanopyGrown >= 1.0) return 1.0;
  return clamp((uCanopyGrown - 0.2) * 2.0 - length(xz + vec2(0.0, 160.0)) / 1900.0, 0.0, 1.0);
}
vec2 canopyAt(vec2 xz) {
  vec2 q = (xz + ${MAP_HALF.toFixed(1)}) / ${(2 * MAP_HALF).toFixed(1)};
  vec2 inside = step(abs(q - 0.5), vec2(0.499));
  return textureLod(uCanopy, q, 0.0).rg * vec2(1.0, ${CANOPY_TOP.toFixed(1)}) * inside.x * inside.y * canopyGrown(xz);
}
float canopyShade(vec2 xz, float lod) {
  vec2 q = (xz + ${MAP_HALF.toFixed(1)}) / ${(2 * MAP_HALF).toFixed(1)};
  vec2 inside = step(abs(q - 0.5), vec2(0.499));
  return smoothstep(0.02, 0.3, textureLod(uCanopy, q, lod).g) * inside.x * inside.y * canopyGrown(xz);
}
`;
