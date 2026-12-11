import { describe, expect, it } from "vitest";
import { castPlan, ecologyFor, monthOfDay, profileSources } from "@/data/ecology";

describe("ecology profiles", () => {
  it("exist for the two finished biomes, with sources", () => {
    for (const id of ["mountain", "redwood"]) {
      const p = ecologyFor(id)!;
      expect(p).toBeTruthy();
      expect(p.animals.items.length).toBeGreaterThan(8);
      expect(p.plants.items.length).toBeGreaterThan(5);
      expect(profileSources(p).length).toBeGreaterThan(10);
      for (const s of profileSources(p)) expect(s.url).toMatch(/^https?:\/\//);
    }
    expect(ecologyFor("kelp")).toBeNull();
  });

  it("maps the scene's equinox to September", () => {
    expect(monthOfDay(265)).toBe(9);
    expect(monthOfDay(1)).toBe(1);
    expect(monthOfDay(365)).toBe(12);
  });

  it("leaves out animals the research says are absent", () => {
    const redwood = castPlan(ecologyFor("redwood")!, 9);
    expect(redwood.visitors.map((v) => v.key)).not.toContain("wolf");
    expect(redwood.visitors.map((v) => v.key)).not.toContain("moose");
    expect(redwood.visitors.map((v) => v.key)).toContain("elk");
    const mountain = castPlan(ecologyFor("mountain")!, 9);
    expect(mountain.visitors.map((v) => v.key)).not.toContain("bison");
    expect(mountain.visitors.map((v) => v.key)).toContain("moose");
    // Grizzlies are rare in that forest, and mountain lions are seldom seen however common.
    expect(mountain.visitors.find((v) => v.key === "grizzly-bear")?.weight).toBe(1);
    expect(mountain.visitors.find((v) => v.key === "mountain-lion")?.weight).toBe(1);
    expect(redwood.visitors.map((v) => v.key)).not.toContain("grizzly-bear");
  });

  it("shows behaviours only in their months", () => {
    const p = ecologyFor("redwood")!;
    const sept = castPlan(p, 9);
    expect(sept.salmonRun).toBe(true);
    expect(sept.bearFishing).toBe(true);
    expect(sept.elkRut).toBe(true);
    expect(sept.eaglesNesting).toBe(false);
    expect(sept.eagleNest).toBe(true);
    const may = castPlan(p, 5);
    expect(may.eaglesNesting).toBe(true);
    expect(may.bearFishing).toBe(false);
    expect(sept.happening.length).toBeGreaterThan(2);
  });
});
