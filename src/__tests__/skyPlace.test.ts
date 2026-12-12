import { describe, expect, it } from "vitest";
import { placeSkyPill, type SkySpace } from "@/components/skyPlace";

const PILL = 190;
const HALF_PANEL = 170;
const forest = (width: number, capsule = 628): SkySpace => ({
  bar: { left: 16, right: width - 16 },
  markRight: 234,
  capsuleLeft: width - 16 - capsule,
  panelRight: 356,
  pillWidth: PILL,
  halfPanel: HALF_PANEL,
});
const account = (width: number, name = 314, capsule = 516): SkySpace => ({
  bar: { left: 16, right: width - 432 },
  markRight: name,
  capsuleLeft: width - 432 - capsule,
  pillWidth: PILL,
  halfPanel: HALF_PANEL,
});

describe("where the sky pill goes", () => {
  it("never touches the wordmark or the buttons, at any width, name or view", () => {
    for (let width = 768; width <= 2200; width += 7) {
      for (const s of [forest(width), forest(width, 460), account(width), account(width, 180), account(width, 420, 348)]) {
        const { x, row } = placeSkyPill(s);
        if (row === 1) continue;
        expect(x - PILL / 2).toBeGreaterThan(s.markRight);
        expect(x + PILL / 2).toBeLessThan(s.capsuleLeft);
      }
    }
  });

  it("keeps the panel it opens into on the screen", () => {
    for (let width = 768; width <= 2200; width += 7) {
      for (const s of [forest(width), account(width)]) {
        const { x } = placeSkyPill(s);
        if (s.bar.right - s.bar.left < HALF_PANEL * 2) continue;
        expect(x - HALF_PANEL).toBeGreaterThanOrEqual(s.bar.left);
        expect(x + HALF_PANEL).toBeLessThanOrEqual(Math.max(s.bar.right, s.panelRight! + 14 + PILL / 2 + HALF_PANEL || 0));
      }
    }
  });

  it("sits in the middle when it can, beside the buttons on a laptop, and below when there is no gap", () => {
    expect(placeSkyPill(forest(1728))).toEqual({ x: 864, row: 0 });
    expect(placeSkyPill(forest(1280)).row).toBe(0);
    expect(placeSkyPill(forest(1280)).x).toBeLessThan(640);
    expect(placeSkyPill(account(1280)).row).toBe(1);
  });

  it("clears the territory panel when it drops to the second row", () => {
    const { x, row } = placeSkyPill(forest(800));
    expect(row).toBe(1);
    expect(x - PILL / 2).toBeGreaterThan(356);
  });
});
