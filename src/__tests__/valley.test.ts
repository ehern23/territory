import { describe, expect, it } from "vitest";
import { riverGeometry } from "@/three/world/Stream";
import { accountClearings, GLADE_RADIUS, LAKE, lakeDistance, riverAt, RIVERS, terrainHeight, WATERFALLS } from "@/three/layout";

describe("the river through the valley", () => {
  it("keeps the original lake level, falls and junctions", () => {
    expect(LAKE.level).toBeCloseTo(-16.156205, 5);
    expect(WATERFALLS.map(({ top, base }) => [top.x, base.x, base.z].map(Math.round))).toEqual([
      [916, 826, -1254], [-127, -115, -698], [-1473, -1435, -258], [635, 588, -711],
      [-1496, -1485, -298], [-1394, -1380, -226], [-1421, -1408, -241], [-1150, -1135, -159],
    ]);
    const [, east, creek] = RIVERS;
    expect(east.path.at(-1)?.toArray()).toEqual([130, -248]);
    expect(creek.path.at(-1)?.toArray()).toEqual([-74, 30]);
  });

  it.each(RIVERS)("carries the current forward on both banks of $id after subdivision", (river) => {
    const mesh = riverGeometry(river);
    const current = mesh.getAttribute("aCurrent");
    const positions = mesh.getAttribute("position");
    const along = mesh.getAttribute("aAlong");
    expect(current.count).toBeGreaterThan(2 * river.path.length);
    for (let i = 0; i < current.count; i += 2) {
      expect(Number.isFinite(positions.getY(i))).toBe(true);
      expect(positions.getY(i)).toBe(positions.getY(i + 1));
      expect(current.getZ(i)).toBe(current.getZ(i + 1));
      if (i > 0) {
        expect(current.getZ(i)).toBeGreaterThan(current.getZ(i - 2));
        expect(along.getX(i)).toBeGreaterThan(along.getX(i - 2));
      }
    }
    mesh.dispose();
  });

  it.each(RIVERS)("keeps $id flowing downstream in a continuous carved bed", (river) => {
    let channel = 0;
    let original = 0;
    const { path, station, valley, levels, widths } = river;
    expect(station).toHaveLength(path.length);
    expect(valley).toHaveLength(path.length);
    expect(valley[0]).toBe(0);
    expect(valley.at(-1)).toBe(0);
    for (let i = 1; i < path.length; i++) {
      const p = path[i];
      expect(station[i]).toBeGreaterThan(station[i - 1]);
      if (lakeDistance(p.x, p.y) < 1.3) expect(valley[i]).toBe(0);
      if (!valley[i]) continue;
      expect(levels[i]).toBeLessThanOrEqual(levels[i - 1]);
      expect(riverAt(p.x, p.y).d).toBeCloseTo(0);
      expect(terrainHeight(p.x, p.y)).toBeLessThan(levels[i]);
      for (const glade of accountClearings()) {
        expect(Math.hypot(glade.x - p.x, glade.z - p.y)).toBeGreaterThan(GLADE_RADIUS + widths[i]);
      }
      channel += Math.hypot(p.distanceTo(path[i - 1]), levels[i] - levels[i - 1]);
      original += station[i] - station[i - 1];
    }
    expect(channel).toBeGreaterThan(original * 1.025);
  });
});
