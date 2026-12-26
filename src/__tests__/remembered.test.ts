import { describe, expect, it } from "vitest";
import { FULL, heldAt, keep, placeKey, recall, scaleOf, startAt, steppedDown } from "@/three/perf/remembered";

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const memory = (start?: string) => {
  let data = start ?? null;
  return { getItem: () => data, setItem: (_: string, v: string) => void (data = v), read: () => data };
};

describe("what a device could hold", () => {
  it("starts in full on a device it hasn't met", () => {
    expect(startAt(null, NOW)).toEqual({ ...FULL, trying: false });
    expect(scaleOf(FULL)).toBe(1);
  });

  it("starts the next visit where the last one settled", () => {
    const once = steppedDown(null, { steps: 1, low: false }, false, NOW);
    const twice = steppedDown(once, { steps: 2, low: false }, false, NOW);
    expect(startAt(twice, NOW)).toEqual({ steps: 2, low: false, trying: false });
    expect(scaleOf(twice)).toBeCloseTo(0.7225);
  });

  it("tries one step sharper after a steady visit, and waits two weeks when that fails", () => {
    const steady = heldAt(null, { steps: 2, low: false });
    expect(startAt(steady, NOW)).toEqual({ steps: 1, low: false, trying: true });
    const failed = heldAt(steppedDown(steady, { steps: 2, low: false }, true, NOW), { steps: 2, low: false });
    expect(startAt(failed, NOW + DAY)).toMatchObject({ steps: 2, trying: false });
    expect(startAt(failed, NOW + 15 * DAY)).toMatchObject({ steps: 1, trying: true });
    // Ground cover comes back before sharpness does, and full is as far as it goes.
    expect(startAt(heldAt(null, { steps: 3, low: true }), NOW)).toEqual({ steps: 3, low: false, trying: true });
    expect(startAt(heldAt(null, FULL), NOW)).toEqual({ ...FULL, trying: false });
  });

  it("keeps each forest and window size apart, a dozen at most, and survives bad storage", () => {
    const s = memory();
    const a = placeKey("redwood", 1456, 868, false, 2);
    expect(a).not.toBe(placeKey("kelp", 1456, 868, false, 2));
    expect(a).not.toBe(placeKey("redwood", 720, 400, false, 2));
    expect(a).toBe(placeKey("redwood", 1460, 870, false, 2));
    for (let i = 0; i < 30; i++) keep(`place-${i}`, heldAt(null, FULL), () => s);
    keep(a, steppedDown(null, { steps: 2, low: false }, false, NOW), () => s);
    expect(Object.keys(JSON.parse(s.read()!))).toHaveLength(12);
    expect(recall(a, () => s)).toMatchObject({ steps: 2, steady: false });
    expect(recall(a, () => memory("{broken"))).toBeNull();
    expect(recall(a, () => memory(JSON.stringify({ [a]: { steps: -4, low: "no" } })))).toBeNull();
    expect(recall(a, () => { throw new Error("blocked"); })).toBeNull();
    const broken = memory("{broken");
    keep(a, heldAt(null, FULL), () => broken);
    expect(recall(a, () => broken)).toMatchObject({ steps: 0, steady: true });
  });
});
