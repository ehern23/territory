import * as THREE from "three";

/**
 * Photo-scanned surfaces (CC0, see public/assets/CREDITS.md), prepared by
 * scripts/build-scans.py and scripts/build-props.mjs.
 *
 * They load once, alongside the baked world and before the scene mounts, so
 * everything downstream reads them synchronously and nothing swaps in front
 * of the viewer. If they can't be had (blocked, offline, too slow), the
 * getters return null and each surface falls back to what it painted for
 * itself before.
 */

export type BarkKind = "oak" | "redwood" | "pine" | "pale";
export type LeafKind = "broad" | "laurel" | "needle" | "grass" | "fern";

/** Terrain layers, in the order build-scans.py writes them. */
export const GROUND = { litter: 0, moss: 1, grass: 2, pebbles: 3, cliff: 4, sand: 5, mud: 6 } as const;
const GROUND_LAYERS = Object.keys(GROUND).length;

export interface BarkScan {
  map: THREE.Texture;
  /** Tangent normal xy in RG, height in B. */
  normalMap: THREE.Texture;
  /** Mean linear colour, so a species tint lands where it is asked to. */
  mean: THREE.Color;
}

export interface GroundScan {
  color: THREE.DataArrayTexture;
  normal: THREE.DataArrayTexture;
  /** Mean linear luminance per layer. */
  mean: number[];
}

/** Boulders, a stump and a fallen trunk, each a bare geometry in metres with y up. */
export interface PropScan {
  geometry: THREE.BufferGeometry;
  map: THREE.Texture | null;
  normalMap: THREE.Texture | null;
}
export interface PropScans {
  rocks: PropScan[];
  stump: PropScan;
  trunk: PropScan;
}

interface Scans {
  bark: Record<BarkKind, BarkScan>;
  leaf: Record<LeafKind, THREE.DataTexture>;
  ground: GroundScan;
  props: PropScans | null;
}

let scans: Scans | null = null;
export const barkScan = (kind: BarkKind) => scans?.bark[kind] ?? null;
export const leafScan = (kind: LeafKind) => scans?.leaf[kind] ?? null;
export const groundScan = () => scans?.ground ?? null;
export const propScans = () => scans?.props ?? null;

const DIR = "assets/scans/";
/** Past this the scene starts without them rather than keep someone waiting. */
const PATIENCE = 12_000;

async function bitmap(file: string, signal: AbortSignal, flip = false) {
  const res = await fetch(DIR + file, { signal });
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return createImageBitmap(await res.blob(), { imageOrientation: flip ? "flipY" : "none", colorSpaceConversion: "none", premultiplyAlpha: "none" });
}

function pixels(image: ImageBitmap, size: number, height = size) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2d canvas unavailable");
  ctx.drawImage(image, 0, 0, size, height);
  return ctx.getImageData(0, 0, size, height).data;
}

/** Mean linear colour of sRGB pixels. */
export function meanLinear(data: ArrayLike<number>, stride = 4 * 37): THREE.Color {
  const c = new THREE.Color(0, 0, 0);
  const t = new THREE.Color();
  let n = 0;
  for (let i = 0; i < data.length; i += stride) {
    c.add(t.setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, THREE.SRGBColorSpace));
    n++;
  }
  return c.multiplyScalar(1 / Math.max(1, n));
}

const luminance = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;

function mipmapped<T extends THREE.Texture>(t: T, srgb: boolean, anisotropy: number, wrap = true) {
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

async function loadBark(kind: BarkKind, signal: AbortSignal): Promise<BarkScan> {
  // Flipped on decode, because three can't flip an ImageBitmap on upload.
  const [color, normal] = await Promise.all([bitmap(`bark-${kind}.webp`, signal, true), bitmap(`bark-${kind}-n.webp`, signal, true)]);
  return {
    map: mipmapped(new THREE.Texture(color), true, 8),
    normalMap: mipmapped(new THREE.Texture(normal), false, 8),
    mean: meanLinear(pixels(color, 128)),
  };
}

/** Colour and coverage travel as two opaque images: a browser is free to drop the colour under transparent texels, and that colour is what keeps mip levels from fringing. */
async function loadLeaf(kind: LeafKind, size: number, signal: AbortSignal) {
  const [color, alpha] = await Promise.all([bitmap(`leaf-${kind}.webp`, signal), bitmap(`leaf-${kind}-a.webp`, signal)]);
  const side = Math.min(size, color.width);
  const tall = Math.round((side * color.height) / color.width);
  const rgba = pixels(color, side, tall);
  const a = pixels(alpha, side, tall);
  for (let i = 0; i < rgba.length; i += 4) rgba[i + 3] = a[i];
  return mipmapped(new THREE.DataTexture(new Uint8Array(rgba.buffer), side, tall, THREE.RGBAFormat), true, 4, false);
}

async function loadGround(size: number, signal: AbortSignal): Promise<GroundScan> {
  const layer = size * size * 4;
  const color = new Uint8Array(layer * GROUND_LAYERS);
  const normal = new Uint8Array(layer * GROUND_LAYERS);
  const mean: number[] = [];
  await Promise.all(
    Array.from({ length: GROUND_LAYERS }, async (_, i) => {
      const [c, n] = await Promise.all([bitmap(`ground-${i}.webp`, signal), bitmap(`ground-${i}-n.webp`, signal)]);
      const cp = pixels(c, size);
      color.set(cp, layer * i);
      normal.set(pixels(n, size), layer * i);
      mean[i] = luminance(meanLinear(cp));
    }),
  );
  return {
    color: mipmapped(new THREE.DataArrayTexture(color, size, size, GROUND_LAYERS), true, 4),
    normal: mipmapped(new THREE.DataArrayTexture(normal, size, size, GROUND_LAYERS), false, 2),
    mean,
  };
}

/** Unpack a quantised attribute to plain floats, so it can be moved and scaled freely. */
function floats(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  return new THREE.BufferAttribute(out, a.itemSize);
}

/** The props are a nicety on top of the surfaces: failing here costs only them. */
async function loadProps(signal: AbortSignal): Promise<PropScans | null> {
  try {
    const [{ GLTFLoader }, { MeshoptDecoder }, res] = await Promise.all([
      import("three/addons/loaders/GLTFLoader.js"),
      import("three/addons/libs/meshopt_decoder.module.js"),
      fetch(DIR + "props.glb", { signal }),
    ]);
    if (!res.ok) return null;
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await res.arrayBuffer(), "");
    gltf.scene.updateMatrixWorld(true);
    const found: { name: string; prop: PropScan }[] = [];
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geometry = new THREE.BufferGeometry();
      for (const k of ["position", "normal", "uv"]) geometry.setAttribute(k, floats(mesh.geometry.getAttribute(k)));
      geometry.setIndex(mesh.geometry.index);
      geometry.applyMatrix4(mesh.matrixWorld);
      const { map, normalMap } = mesh.material as THREE.MeshStandardMaterial;
      found.push({ name: `${mesh.name} ${mesh.parent?.name ?? ""}`, prop: { geometry, map, normalMap } });
    });
    const rocks = found.filter((f) => f.name.includes("rock")).map((f) => f.prop);
    const stump = found.find((f) => f.name.includes("stump"))?.prop;
    const trunk = found.find((f) => f.name.includes("trunk"))?.prop;
    return rocks.length && stump && trunk ? { rocks, stump, trunk } : null;
  } catch {
    return null;
  }
}

/** Never rejects: without scans the scene paints its own surfaces. */
export async function loadScans() {
  if (scans || typeof createImageBitmap === "undefined") return;
  const q = new URLSearchParams(location.search);
  if (q.has("noscans")) return;
  const small = matchMedia("(pointer: coarse)").matches || q.has("lite");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PATIENCE);
  const { signal } = controller;
  try {
    const [oak, redwood, pine, pale, broad, laurel, needle, grass, fern, ground, props] = await Promise.all([
      loadBark("oak", signal),
      loadBark("redwood", signal),
      loadBark("pine", signal),
      loadBark("pale", signal),
      loadLeaf("broad", small ? 1024 : 2048, signal),
      loadLeaf("laurel", 1024, signal),
      loadLeaf("needle", small ? 768 : 1536, signal),
      loadLeaf("grass", small ? 512 : 1024, signal),
      loadLeaf("fern", 512, signal),
      loadGround(small ? 512 : 1024, signal),
      loadProps(signal),
    ]);
    scans = { bark: { oak, redwood, pine, pale }, leaf: { broad, laurel, needle, grass, fern }, ground, props };
    performance.mark("territory:scans");
  } catch {
    controller.abort();
  } finally {
    clearTimeout(timer);
  }
}

/** Scanned normals keep only xy (the third channel holds height); three rebuilds z behind this define. */
export const PACKED_NORMAL = { USE_PACKED_NORMALMAP: "" };
