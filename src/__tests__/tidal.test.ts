import { describe, it, expect } from "vitest";
import { floorAt, shelf } from "@/three/biomes/level";
import { garden, fronds, stilts } from "@/three/biomes/garden";
import { accountClearings } from "@/three/layout";
describe("coastal habitats", () => {
  it("keeps the camera, account anchors and plants on the same bed", () => {
    for (const b of ["kelp", "mangrove", "mountain", "redwood"] as const) {
      const y = floorAt(b, 241, -103, () => 52);
      expect(y).toEqual(b === "kelp" ? shelf(241, -103) : b === "mangrove" ? 0 : 52);
    }
    const clear = accountClearings();
    for (const kelp of [true, false]) {
      const stands = garden(kelp);
      expect(stands.length).toBeGreaterThan(800);
      expect(stands.every((p) => clear.every((c) => Math.hypot(p.x - c.x, p.z - c.z) >= 77))).toBe(true);
      expect(stands.every((p) => p.y === (kelp ? shelf(p.x, p.z) : 0))).toBe(true);
    }
  });
  it("builds finite indexed ribbons and roots", () => {
    for (const g of [fronds(2, 4, 13), fronds(6, 24, 46), stilts(142)]) {
      expect(g.index!.array.every((i) => i < g.attributes.position.count)).toBe(true);
      expect(g.attributes.normal.array.every(Number.isFinite)).toBe(true);
      g.dispose();
    }
  });
});
