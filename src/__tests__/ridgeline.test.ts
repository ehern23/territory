import { describe, expect, it } from "vitest";
import { terrainHeight, WATERFALLS } from "@/three/layout";

describe("the mountain backdrop", () => {
  it("retains the basin, entrance to the lookout and both waterfall drops from 20a2dbb", () => {
    // Fixed reference points guard the camera path and the transition into the height atlas.
    expect(terrainHeight(0, 0)).toBeCloseTo(-2.330418, 4);
    expect(terrainHeight(312, -916)).toBeCloseTo(221.972904, 4);
    expect(terrainHeight(-1200, -1200)).toBeCloseTo(522.867824, 4);
    expect(terrainHeight(1200, 1000)).toBeCloseTo(368.073952, 4);
    expect(WATERFALLS[0].top.y - WATERFALLS[0].base.y).toBeCloseTo(282.85178, 4);
    expect(WATERFALLS[1].top.y - WATERFALLS[1].base.y).toBeCloseTo(147.43186, 4);
  });

  it("keeps tall summits while limiting near-vertical spikes at the resolution of the distant mesh", () => {
    // In the old range 383 of these 1449 edges rose or fell by >40m per 20m.
    // Allow occasional cliffs without turning the entire skyline into needles.
    let steep = 0;
    let high = -Infinity;
    let low = Infinity;
    let count = 0;
    for (let z = -2500; z >= -3300; z -= 100) {
      let previous = terrainHeight(-1620, z);
      for (let x = -1600; x <= 1600; x += 20) {
        const h = terrainHeight(x, z);
        if (Math.abs(h - previous) > 40) steep++;
        previous = h;
        count++;
        high = Math.max(high, h);
        low = Math.min(low, h);
      }
    }
    expect(high).toBeGreaterThan(720);
    expect(high - low).toBeGreaterThan(400);
    expect(steep / count).toBeLessThan(0.06);
  });
});
