import { describe, it, expect } from "vitest";
import { floorAt, shelf } from "@/three/biomes/level";
import { garden, fronds, propRoots, stilts } from "@/three/biomes/garden";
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
  it("springs every prop root from the trunk, even where the trunk leans", () => {
    const bole = (y: number) => ({ x: y * 0.2, z: -y * 0.1, r: 1.2 });
    const g = propRoots(7, bole);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    // The first ring of each main root (v = 0, above the braces' elbows) lies inside the bole, with room for its lobes.
    let inside = 0;
    for (let i = 0; i < p.count; i++) {
      if (uv.getY(i) !== 0) continue;
      const b = bole(p.getY(i));
      if (Math.hypot(p.getX(i) - b.x, p.getZ(i) - b.z) < b.r * 0.9) inside++;
    }
    expect(inside).toBeGreaterThanOrEqual(14 * 13);
    expect(p.array.every(Number.isFinite)).toBe(true);
    g.dispose();
  });
  it("gives every kelp blade coordinates to be shaded by", () => {
    const g = fronds(3, 4, 15);
    const uv = g.attributes.uv;
    const along = Array.from({ length: uv.count }, (_, i) => uv.getY(i));
    expect(Math.max(...along)).toBe(1);
    expect(along.some((t) => t < 0)).toBe(true); // stipes and bulbs
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeLessThan(1.2);
    g.dispose();
  });
  it("builds finite indexed ribbons and roots", () => {
    for (const g of [fronds(2, 4, 13), fronds(6, 24, 46), stilts(142)]) {
      expect(g.index!.array.every((i) => i < g.attributes.position.count)).toBe(true);
      expect(g.attributes.normal.array.every(Number.isFinite)).toBe(true);
      g.dispose();
    }
  });
});
