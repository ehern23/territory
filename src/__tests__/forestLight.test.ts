import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { airLight } from "@/three/world/airLight";
import { AIR_SCALE, AirPass, airSize } from "@/three/world/airPass";
import { inGap } from "@/three/world/WildForest";
import { BIOMES } from "@/three/biomes/biomes";
import { buildFoliageGeometry } from "@/three/flora/treeMeshes";
import { fernGeometry } from "@/three/world/GroundCover";
import { mountainFactor } from "@/three/layout";

const CLEAR = { cover: 0.1, heavy: 0, dim: 0, rain: 0, wind: 1, haze: 0, lightning: 0 };
const at = (el: number, east = true, over: Partial<typeof CLEAR> = {}, night = 0) =>
  airLight(
    {
      sunElevationDeg: el,
      sunDir: new THREE.Vector3(east ? 0.8 : -0.8, Math.sin((el * Math.PI) / 180), 0.2),
      night,
      golden: el > -4 && el < 12 ? 1 : 0,
      lightIntensity: night ? 2 : 4,
      weather: { ...CLEAR, ...over },
    },
    1,
    { beam: 0, pool: 0, power: 0 },
  );

describe("light in the forest air", () => {
  it("shows beams when the sun is low and hardly at all at noon", () => {
    expect(at(14).beam).toBeGreaterThan(at(60).beam * 2);
    expect(at(60).beam).toBeGreaterThan(0);
  });

  it("lays the mist at first light and burns it off by mid-morning", () => {
    expect(at(8).pool).toBeGreaterThan(at(8, false).pool * 1.8);
    expect(at(8).pool).toBeGreaterThan(at(50).pool * 4);
    expect(at(-30, true, {}, 1).pool).toBeLessThan(at(8).pool);
  });

  it("loses the beams under cloud, while rain brings mist", () => {
    expect(at(14, true, { dim: 1, heavy: 1 }).beam).toBeLessThan(at(14).beam * 0.2);
    expect(at(50, true, { rain: 1 }).pool).toBeGreaterThan(at(50).pool);
  });
});

describe("the half-size air pass", () => {
  const shared = ["uCamWorld", "uCamPos", "uTan", "uMistColor", "uLightDir", "uWater", "uTime", "uNoise"];
  const make = () => new AirPass(new Map(shared.map((k) => [k, new THREE.Uniform(null)])));
  const renderer = () => {
    const calls: string[] = [];
    return { calls, gl: { setRenderTarget: () => calls.push("target"), render: () => calls.push("draw") } as unknown as THREE.WebGLRenderer };
  };

  it("covers every pixel of the frame, odd sizes included", () => {
    for (const [w, h] of [[2329, 1388], [1683, 1003], [360, 740], [1, 1]]) {
      const [aw, ah] = airSize(w, h);
      expect(aw * AIR_SCALE).toBeGreaterThanOrEqual(w);
      expect(ah * AIR_SCALE).toBeGreaterThanOrEqual(h);
      expect((aw - 1) * AIR_SCALE).toBeLessThan(w);
      expect((ah - 1) * AIR_SCALE).toBeLessThan(h);
    }
  });

  it("draws nothing when the air is empty or there is no depth to walk to", () => {
    const pass = make();
    const { calls, gl } = renderer();
    pass.uniforms.uDepth.value = new THREE.Texture();
    expect(pass.render(gl)).toBe(false);
    pass.uniforms.uDepth.value = null;
    pass.uniforms.uBeam.value = 0.5;
    expect(pass.render(gl)).toBe(false);
    expect(calls).toEqual([]);
  });

  it("walks for beams alone or for mist alone", () => {
    const pass = make();
    pass.uniforms.uDepth.value = new THREE.Texture();
    for (const [beam, pool] of [[0.5, 0], [0, 0.002]]) {
      pass.uniforms.uBeam.value = beam;
      pass.uniforms.uPool.value = pool;
      const { calls, gl } = renderer();
      expect(pass.render(gl)).toBe(true);
      expect(calls).toEqual(["target", "draw"]);
    }
  });
});

describe("evergreens", () => {
  const conifers = [...BIOMES.mountain.species, ...BIOMES.redwood.species].filter((s) => s.kind === "conifer");

  it("carry limbs of uneven reach, so the outline is ragged", () => {
    for (const s of conifers.filter((s) => s.name !== "pine")) {
      const limbs = s.shape().branches.filter((b) => b.level === 2);
      expect(limbs.length, s.name).toBeGreaterThan(20);
      const reach = limbs.map(({ points }) => Math.hypot(points.at(-1)!.x - points[0].x, points.at(-1)!.z - points[0].z));
      const next = reach.slice(1).map((r, i) => Math.abs(r - reach[i]) / Math.max(r, reach[i]));
      expect(next.reduce((a, b) => a + b, 0) / next.length, s.name).toBeGreaterThan(0.15);
    }
  });

  it("point each spray the way its twig grows", () => {
    const shape = BIOMES.mountain.species.find((s) => s.name === "spruce")!.shape();
    const k = shape.cards.findIndex((c) => c.along);
    const pos = buildFoliageGeometry(shape).attributes.position;
    const corner = (q: number) => new THREE.Vector3().fromBufferAttribute(pos as THREE.BufferAttribute, k * 4 + q);
    const u = corner(1).sub(corner(0)).normalize();
    expect(u.dot(shape.cards[k].along!)).toBeGreaterThan(0.95);
  });
});

describe("gaps in the wood", () => {
  it("open a small share of the valley and leave the slopes whole", () => {
    let valley = 0;
    let open = 0;
    for (let x = -1400; x < 1400; x += 14)
      for (let z = -1600; z < 1200; z += 14) {
        if (mountainFactor(x, z) > 0.25) expect(inGap(x, z)).toBe(false);
        else {
          valley++;
          if (inGap(x, z)) open++;
        }
      }
    expect(open / valley).toBeGreaterThan(0.08);
    expect(open / valley).toBeLessThan(0.25);
  });
});

describe("ferns", () => {
  it("arch: every frond climbs, then hangs at the tip", () => {
    const fronds = 10;
    const segs = 4;
    const p = fernGeometry(fronds, segs).attributes.position;
    for (let f = 0; f < fronds; f++) {
      const y = Array.from({ length: segs + 1 }, (_, s) => (p.getY((f * (segs + 1) + s) * 2) + p.getY((f * (segs + 1) + s) * 2 + 1)) / 2);
      const top = y.indexOf(Math.max(...y));
      expect(top).toBeGreaterThan(0);
      expect(y[segs]).toBeLessThan(y[top] + 1e-6);
    }
  });
});
