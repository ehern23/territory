import { describe, expect, it } from "vitest";
import { terrainHeight } from "@/three/layout";
import { unpack } from "@/three/world/prepare";
import { gridAxis, packRelief, sampleRelief, segments, unpackRelief } from "@/three/world/relief";
import { ROCK_SIZE } from "@/three/world/rockTexture";

describe("terrain elevations", () => {
  it("round trips steep descents, negative heights and row boundaries", () => {
    const heights = Float32Array.of(-256, 1791.95, -3.71, -11, 0.02, 600.514, -10);
    const actual = unpackRelief(packRelief(heights));
    for (let i = 0; i < heights.length; i++) {
      expect(Math.abs(actual[i] - heights[i])).toBeLessThanOrEqual(1 / 64);
    }
    for (const invalid of [-257, 1792, Infinity, NaN]) {
      expect(() => packRelief(Float32Array.of(invalid))).toThrow(RangeError);
    }
  });

  it("samples the same warped mesh as the walkable ground, including the Z offset", () => {
    const axis = gridAxis(36);
    const heights = sampleRelief(36);
    expect([axis[0], axis[18], axis[36]]).toEqual([-5200, 0, 5200]);
    for (const j of [0, 8, 16, 18, 23, 36]) {
      for (const i of [0, 5, 18, 32, 36]) {
        expect(heights[j * axis.length + i]).toBe(Math.fround(terrainHeight(axis[i], Math.fround(axis[j] - 160))));
      }
    }
  });

  it.each([384, 640])("accepts exactly one correctly sized extension for the %i world", (size) => {
    const offset = 6 * size ** 2 + 8 * ROCK_SIZE ** 2 + 1024 ** 2;
    const n = (segments(size === 384) + 1) ** 2;
    const bytes = new ArrayBuffer(offset + 2 * n);
    new Uint16Array(bytes, offset).set([8192 + 64, 65535]);
    const decoded = unpack(bytes, size);
    expect(decoded.relief?.length).toBe(n);
    expect(decoded.relief?.[0]).toBe(2);
    expect(decoded.relief?.[n - 1]).toBe(2 - 1 / 32);
    expect(unpack(bytes.slice(0, offset), size).relief).toBeNull();
    expect(() => unpack(bytes.slice(0, -2), size)).toThrow("Incomplete");
    expect(() => unpack(new ArrayBuffer(bytes.byteLength + 2), size)).toThrow("Incomplete");
  });
});
