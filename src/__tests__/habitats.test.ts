import { it, expect, describe } from "vitest";
import { Vector3 } from "three";
import { feed, feedingSite } from "@/three/wildlife/foodWeb";
import { swimmer, ray, macaque, rodent, crocodile } from "@/three/wildlife/coastModels";
import { guideFor } from "@/three/falcon/body";
import { lookout, lookoutFloor } from "@/three/falcon/lair";
import { useBiomeStore } from "@/store/useBiomeStore";
import { tidal } from "@/three/biomes/level";

describe.each(["mountain", "redwood", "kelp", "mangrove"] as const)("Feeding behavior in %s", (biome) => {
  it("foragers deplete a food patch and hunters pursue, catch and rest", () => {
    const s = feedingSite(biome, 0, new Vector3(), 10);
    let splashes = 0,
      resting = false;
    for (let i = 0; i < 60 * 90; i++) {
      feed(s, 1 / 60, biome === "mangrove", () => splashes++);
      if (s.catches > 0 && s.lock < 0 && s.rest > 0) resting = true;
    }
    expect(s.consumed).toBeGreaterThan(0);
    expect(s.catches).toBeGreaterThan(0);
    expect(resting).toBe(true);
    expect(splashes > 0).toBe(biome === "mangrove");
    expect(s.food.every((p) => p.remaining >= 0 && p.remaining <= 1)).toBe(true);
    expect(s.prey.every((f) => Number.isFinite(f.p.length()))).toBe(true);
  });
  if (tidal(biome))
    it("has a matching host and no invisible cliff floor", () => {
      const prev = useBiomeStore.getState().biome;
      try {
        useBiomeStore.getState().setBiome(biome);
        const host = guideFor(biome, "cretaceous"),
          pose = lookout(host, 1);
        expect(host).toBe(biome === "kelp" ? "medusa" : "falcon");
        expect(pose.eye.y).toBeLessThan(60);
        expect(lookoutFloor(pose.eye.x, pose.eye.z)).toBeNull();
        expect(!!pose.hover).toBe(biome === "kelp");
      } finally {
        useBiomeStore.getState().setBiome(prev);
      }
    });
});
it("animal meshes have finite positions and normals", () => {
  for (const g of [swimmer(true), swimmer(false), ray(), macaque(), rodent(), crocodile()]) {
    expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
    expect(g.attributes.normal.array.every(Number.isFinite)).toBe(true);
    g.dispose();
  }
});
