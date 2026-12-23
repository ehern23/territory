import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { existsSync, readFileSync, statSync, readdirSync } from "node:fs";
import { paintCanopy, CANOPY_TOP } from "@/three/world/canopyMap";
import { MAP_HALF } from "@/three/layout";
import { GROUND, barkScan, groundScan, leafScan, loadScans, meanLinear, propScans } from "@/three/scans";
import { generateTree } from "@/three/flora/generateTree";
import { propRoots, stilts } from "@/three/biomes/garden";
import { buildBarkGeometry } from "@/three/flora/treeMeshes";

const SIZE = 256;
const texel = (x: number) => Math.round(((x + MAP_HALF) / (2 * MAP_HALF)) * SIZE - 0.5);

describe("canopy map", () => {
  it("marks trunks as contact, crowns as height, and leaves open ground empty", () => {
    const data = paintCanopy([{ x: 100, z: -200, r: 12, height: CANOPY_TOP / 2, crown: 60 }], SIZE);
    const at = (x: number, z: number) => {
      const k = (texel(z) * SIZE + texel(x)) * 2;
      return [data[k], data[k + 1]];
    };
    expect(at(100, -200)[0]).toBe(255);
    expect(at(100, -200)[1]).toBeGreaterThan(110);
    expect(at(100, -200)[1]).toBeLessThanOrEqual(128);
    expect(at(140, -200)[0]).toBe(0); // under the crown, clear of the trunk
    expect(at(140, -200)[1]).toBeGreaterThan(0);
    expect(at(300, -200)).toEqual([0, 0]);
  });

  it("keeps the taller of two crowns, and copes with trees at the edge of the map", () => {
    const low = { x: 0, z: 0, r: 2, height: 10, crown: 40 };
    const tall = { ...low, height: 40 };
    const k = (texel(0) * SIZE + texel(0)) * 2 + 1;
    expect(paintCanopy([tall, low], SIZE)[k]).toBe(paintCanopy([tall], SIZE)[k]);
    expect(() => paintCanopy([{ ...tall, x: MAP_HALF, z: -MAP_HALF - 10 }], SIZE)).not.toThrow();
  });
});

describe("scanned surfaces", () => {
  it("fall back to painted ones when nothing can be loaded", async () => {
    await expect(loadScans()).resolves.toBeUndefined();
    expect(barkScan("oak")).toBeNull();
    expect(leafScan("broad")).toBeNull();
    expect(groundScan()).toBeNull();
    expect(propScans()).toBeNull();
  });

  it("averages colour in linear light", () => {
    const half = meanLinear([255, 255, 255, 255, 0, 0, 0, 255], 4);
    expect(half.r).toBeCloseTo(0.5);
  });

  it("are all in the repository, credited, and small enough to load with the page", () => {
    const dir = "public/assets/scans/";
    for (const i of Object.values(GROUND)) {
      expect(existsSync(`${dir}ground-${i}.webp`)).toBe(true);
      expect(existsSync(`${dir}ground-${i}-n.webp`)).toBe(true);
    }
    for (const kind of ["oak", "redwood", "pine", "pale"]) expect(existsSync(`${dir}bark-${kind}-n.webp`)).toBe(true);
    for (const kind of ["broad", "laurel", "needle", "grass", "fern"]) expect(existsSync(`${dir}leaf-${kind}-a.webp`)).toBe(true);
    const total = readdirSync(dir).reduce((n, f) => n + statSync(dir + f).size, 0);
    expect(total).toBeLessThan(7e6);
    const credits = readFileSync("public/assets/CREDITS.md", "utf8");
    for (const id of readFileSync("scripts/build-scans.py", "utf8").match(/"(?:LeafSet|Leaf)\d+"/g) ?? []) expect(credits).toContain(id.slice(1, -1));
  });
});

/** The share of triangles that face the other way from their own normals: seen from outside, those are holes. */
function insideOut(g: THREE.BufferGeometry) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const idx = g.index!.array;
  const [a, b, c, face, mean] = Array.from({ length: 5 }, () => new THREE.Vector3());
  let wrong = 0;
  for (let i = 0; i < idx.length; i += 3) {
    a.fromBufferAttribute(p, idx[i]);
    b.fromBufferAttribute(p, idx[i + 1]).sub(a);
    c.fromBufferAttribute(p, idx[i + 2]).sub(a);
    face.crossVectors(b, c);
    if (face.lengthSq() < 1e-10) continue;
    mean.set(0, 0, 0);
    for (let k = 0; k < 3; k++) mean.add(a.fromBufferAttribute(n, idx[i + k]));
    if (face.normalize().dot(mean.normalize()) < 0.2) wrong++;
  }
  return wrong / (idx.length / 3);
}

/** Signed volume: positive when a tube's triangles face out. */
function volume(g: THREE.BufferGeometry) {
  const p = g.attributes.position;
  const idx = g.index!.array;
  const [a, b, c] = Array.from({ length: 3 }, () => new THREE.Vector3());
  let v = 0;
  for (let i = 0; i < idx.length; i += 3) v += a.fromBufferAttribute(p, idx[i]).dot(b.fromBufferAttribute(p, idx[i + 1]).cross(c.fromBufferAttribute(p, idx[i + 2]))) / 6;
  return v;
}

describe("wood", () => {
  const shape = generateTree({ seed: 11, height: 90, trunkRadius: 6, limbs: [], spread: 1, upright: 0.6, lean: 3, depth: 2, cardSize: 4, leafDensity: 1, clearBole: 0.4 });
  it("is solid from outside, near and far, with normals that agree", () => {
    for (const lowDetail of [false, true]) {
      const g = buildBarkGeometry(shape, { lowDetail });
      expect(insideOut(g)).toBeLessThan(0.02);
      expect(volume(g)).toBeGreaterThan(0);
      g.dispose();
    }
  });
  it("holds for prop roots and stilts, whose normals follow their faces", () => {
    for (const g of [propRoots(7), stilts(9)]) {
      expect(volume(g)).toBeGreaterThan(0);
      g.dispose();
    }
  });
});
