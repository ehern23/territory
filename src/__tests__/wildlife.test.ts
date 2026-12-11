import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { AURORA_ODDS, auroraTonight, nightIndex } from "@/three/sky/aurora";
import { ALAMOSAURUS, BISON, BLACK_BEAR, BUCK, DEER, ELK, GRIZZLY, MOOSE, MOUNTAIN_LION, RAPTOR, STRIDER, TREX, TRICERATOPS, WOLF } from "@/three/wildlife/species";
import { VisitSchedule, roamer } from "@/three/wildlife/rig";

describe("northern lights", () => {
  it("shares one night from noon to noon", () => {
    const evening = 24 * 1000 + 21;
    const smallHours = 24 * 1001 + 3;
    const nextEvening = 24 * 1001 + 21;
    expect(nightIndex(evening)).toBe(nightIndex(smallHours));
    expect(nightIndex(nextEvening)).toBe(nightIndex(evening) + 1);
  });

  it("is rare in rare mode, always on in always mode, never in off mode", () => {
    const nights = Array.from({ length: 6000 }, (_, i) => 20000 + i);
    const rare = nights.filter((n) => auroraTonight(n, "rare") > 0).length / nights.length;
    expect(rare).toBeGreaterThan(AURORA_ODDS * 0.8);
    expect(rare).toBeLessThan(AURORA_ODDS * 1.2);
    expect(nights.every((n) => auroraTonight(n, "always") >= 0.65)).toBe(true);
    expect(nights.every((n) => auroraTonight(n, "off") === 0)).toBe(true);
  });

  it("gives the same answer for the same night", () => {
    expect(auroraTonight(21345, "rare")).toBe(auroraTonight(21345, "rare"));
  });
});

describe("walking animals", () => {
  const all = [DEER, BUCK, ELK, MOOSE, BISON, BLACK_BEAR, GRIZZLY, MOUNTAIN_LION, WOLF, TREX, TRICERATOPS, ALAMOSAURUS, RAPTOR, STRIDER];

  it.each(all.map((s) => [s.id, s] as const))("%s builds clean geometry with feet on the ground", (_, species) => {
    const rig = species.build();
    const geos = [rig.body, rig.head?.geometry, rig.tail?.geometry, ...rig.legs.flatMap((l) => [l.upper, l.lower])].filter(Boolean) as THREE.BufferGeometry[];
    for (const g of geos) {
      const p = g.attributes.position.array as Float32Array;
      expect(p.length).toBeGreaterThan(0);
      expect(Array.from(p).every(Number.isFinite)).toBe(true);
    }
    expect(rig.legs.length === 2 || rig.legs.length === 4).toBe(true);
    for (const l of rig.legs) {
      // The lowest point of each leg at rest sits at ground level.
      l.lower.computeBoundingBox();
      const knee = l.kneeAt ?? [0, -l.knee, 0];
      const foot = l.at[1] + knee[1] + l.lower.boundingBox!.min.y;
      expect(Math.abs(foot)).toBeLessThan(0.25);
    }
  });

  it("roamers stay in their glade", () => {
    const home = new THREE.Vector3(0, 0, 0);
    const drive = roamer({ home, inner: 8, outer: 40, seed: 3, gait: DEER.gait });
    const camera = new THREE.PerspectiveCamera();
    let far = 0;
    for (let i = 0; i < 4000; i++) {
      const p = drive({ dt: 0.05, camera, target: home });
      far = Math.max(far, Math.hypot(p.x, p.z));
    }
    expect(far).toBeLessThan(48);
  });

  it("visitors take turns", () => {
    const s = new VisitSchedule([1, 1, 1], 7, 1);
    s.tick(2, true);
    expect(s.active).toBeGreaterThanOrEqual(0);
    const first = s.active;
    s.tick(2, true);
    expect(s.active).toBe(first);
    s.done();
    expect(s.active).toBe(-1);
    expect(s.next).toBeGreaterThanOrEqual(40);
  });
});

describe("wildlife abundance", () => {
  it("runs from none, through the cast as designed, to abundant", async () => {
    const { abundanceFactor, abundanceLabel, DEFAULT_ABUNDANCE } = await import("@/store/useWildlifeStore");
    expect(abundanceFactor(0)).toBe(0);
    expect(abundanceFactor(DEFAULT_ABUNDANCE)).toBe(1);
    expect(abundanceFactor(1)).toBe(2.5);
    expect(abundanceFactor(1, 1.8)).toBeCloseTo(1.8);
    expect(abundanceLabel(0)).toBe("Empty");
    expect(abundanceLabel(0.5)).toBe("Natural");
    expect(abundanceLabel(1)).toBe("Abundant");
  });
});
