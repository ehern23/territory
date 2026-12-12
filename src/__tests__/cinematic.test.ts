import { describe, it, expect } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { WALK_CAMERA_PRIORITY, patchCenter } from "@/three/explore/patch";
import { filmSize } from "@/three/genesis/renderer";
import { placeName } from "@/three/labelLayout";
import { unpack } from "@/three/world/prepare";
import { sampleMaps } from "@/three/world/worldMaps";
import { sampleRock } from "@/three/world/rockTexture";
import { sampleNoise } from "@/three/world/noiseTexture";
import { generateTree } from "@/three/flora/generateTree";
import { accountTreeParams } from "@/three/flora/accountTrees";
import { buildBarkGeometry } from "@/three/flora/treeMeshes";
import { territory } from "@/data";

describe("ground around the rendered lens", () => {
  it("applies the walking pose between orbit and ground cover", () => {
    expect(WALK_CAMERA_PRIORITY).toBeGreaterThan(-1);
    expect(WALK_CAMERA_PRIORITY).toBeLessThan(0);
    const camera = new PerspectiveCamera();
    for (const z of [870, 94, 80, 58, -10, 870]) {
      camera.position.set(20, 2, z);
      camera.lookAt(20, 12, z - 50);
      for (const width of [270, 300, 260, 220]) {
        const centre = patchCenter(camera, width, new Vector3());
        expect(centre.x).toBeCloseTo(20);
        expect(centre.z).toBeCloseTo(z - 0.3 * width);
      }
    }
  });
  it("roots meet soil without adding account limbs", () => {
    const shape = generateTree(accountTreeParams(territory.accounts[0]));
    const bark = buildBarkGeometry(shape);
    const p = bark.getAttribute("position"),
      state = bark.getAttribute("aBark");
    let buried = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < -0.4 && Math.hypot(p.getX(i), p.getZ(i)) > 2.5 * shape.trunkRadius) {
        expect(state.getX(i)).toBe(0);
        expect(state.getY(i)).toBe(-1);
        buried++;
      }
    }
    expect(buried).toBeGreaterThan(18);
    bark.dispose();
  });
});
describe("presentation bounds", () => {
  it("preserves native edges on desktop and caps retina cost", () => {
    expect(filmSize(1440, 900, 1)).toEqual({ width: 1440, height: 900 });
    expect(filmSize(390, 844, 3)).toEqual({ width: 780, height: 1688 });
    const { width, height } = filmSize(3840, 2160, 2);
    expect(width * height).toBeLessThan(1760000);
  });
  it("keeps nearby labels in bounds and out of the HUD", () => {
    const anchor = { x: 320, y: 125, w: 160, h: 42 };
    const a = placeName(anchor, 360, 780, [], true)!;
    expect(a.x + a.w / 2).toBeLessThanOrEqual(350);
    const b = placeName(anchor, 360, 780, [a], false)!;
    expect(b.y - a.y).toBeGreaterThan(a.h);
    expect(placeName({ ...anchor, x: 370 }, 360, 780, [], false)).toBeNull();
    expect(placeName(anchor, 360, 780, [{ x: 180, y: 200, w: 360, h: 400 }], false)).toBeNull();
  });
});
describe("production world data", () => {
  it("rejects partial data before replacing any textures", () => {
    expect(() => unpack(new ArrayBuffer(8), 384)).toThrow("Incomplete");
  });
  it("round trips every buffer without changing the half floats, colour or normals", () => {
    const maps = sampleMaps(true),
      rock = sampleRock(),
      noise = sampleNoise(1024);
    const packed = Buffer.concat([new Uint8Array(maps.heights.buffer), maps.cover, rock.color, rock.normal, noise]);
    const result = unpack(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length) as ArrayBuffer, maps.size);
    for (const [a, b] of [
      [maps.heights, result.maps.heights],
      [maps.cover, result.maps.cover],
      [rock.color, result.rock.color],
      [rock.normal, result.rock.normal],
      [noise, result.noise],
    ]) {
      expect(a.length).toBe(b.length);
      expect(a.every((v, i) => b[i] === v)).toBe(true);
    }
  }, 25000);
});
