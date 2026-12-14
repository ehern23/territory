import { it, expect } from "vitest";
import { seasonMix, useSeasonStore } from "@/store/useSeasonStore";
import { reconcileTide } from "@/three/biomes/tides";
it("blends seasonal effects continuously between all four stops", () => {
  for (let i = 0; i <= 300; i++) {
    const w = Object.values(seasonMix(i / 100));
    expect(w.reduce((a, b) => a + b)).toBeCloseTo(1);
    expect(w.filter((x) => x > 0).length).toBeLessThanOrEqual(2);
  }
  expect(seasonMix(2.75).winter).toBe(0.75);
  useSeasonStore.getState().setPhase(4);
  expect(useSeasonStore.getState().season).toBe("Winter");
  useSeasonStore.getState().setPhase(1);
});
it("aligns two tide components at full and new moon, with smaller ranges at quarters", () => {
  for (const phase of [0, 0.25, 0.5, 0.75]) {
    const t = reconcileTide(0, phase);
    expect(reconcileTide(12, phase)).toBeCloseTo(t);
    expect(reconcileTide(6, phase)).toBeCloseTo(-t);
    expect(t).toBeCloseTo(phase % 0.5 === 0 ? 0.99 : -0.37);
  }
});
