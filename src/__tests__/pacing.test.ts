import { describe, expect, it } from "vitest";
import { frameBounds, framePacing } from "@/three/perf/pacing";

describe("forest pacing", () => {
  it("targets smoother motion only when there are spare desktop pixels", () => {
    expect(frameBounds(1.9, false, 60)[0]).toBeGreaterThan(45);
    expect(frameBounds(1, false, 60)).toEqual([40, 60]);
    expect(frameBounds(1.5, true, 60)).toEqual([40, 60]);
    expect(frameBounds(1.6, false, 120)).toEqual([60, 100]);
  });
  it("counts long stalls even when most frames are smooth", () => {
    expect(framePacing([])).toEqual({ p95: 0, stalls: 0, late: 0 });
    expect(framePacing([...Array(95).fill(16.67), 18, 20, 25, 50, 110])).toEqual({ p95: 16.67, stalls: 1, late: 5 });
    expect(framePacing(Array(90).fill(25)).late).toBe(90);
  });
});
