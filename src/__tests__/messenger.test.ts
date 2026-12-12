import { afterAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { createRng } from "@/lib/random";
import { DEFAULT_PROFILE, PRESETS } from "@/data/profiles";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import type { FalconFlight } from "@/store/useFalconStore";
import { accountIds, accountPosition, mountainFactor, terrainHeight } from "@/three/layout";
import { getAccountTree } from "@/three/flora/accountTrees";
import { GUIDE_OF, HABITS, type GuideKind } from "@/three/falcon/body";
import { eagleTree, roost, standFor } from "@/three/falcon/perches";
import { lairSite, lookout, lookoutFloor, onLairCliff, overCave, sillTop } from "@/three/falcon/lair";
import { DEEP } from "@/three/falcon/Lair3D";
import { moviePose } from "@/three/movieShots";
import { useWildlifeStore, type FaunaId } from "@/store/useWildlifeStore";
import { moodAt, nextAct, type Ground } from "@/three/falcon/life";

const KINDS = Object.keys(HABITS) as GuideKind[];
const load = (id: string) => useTerritoryStore.getState().loadProfile(PRESETS.find((p) => p.profile.id === id)!.profile, null, { persist: false, announce: false });
afterAll(() => useTerritoryStore.getState().loadProfile(DEFAULT_PROFILE, null, { persist: false, announce: false }));

/** How far a point of the world is from the nearest wood of a tree, less that wood's own thickness. */
function offWood(id: string, world: THREE.Vector3): number {
  const p = world.clone().sub(accountPosition(id));
  const on = new THREE.Vector3();
  let best = Infinity;
  for (const b of getAccountTree(id)!.shape.branches) {
    for (let i = 0; i < b.points.length - 1; i++) {
      new THREE.Line3(b.points[i], b.points[i + 1]).closestPointToPoint(p, true, on);
      best = Math.min(best, on.distanceTo(p) - Math.max(b.radii[i], b.radii[i + 1]));
    }
  }
  return best;
}

describe("the messenger's size", () => {
  it("belongs with the animals round it once it is out in the forest", () => {
    const wings = (k: GuideKind) => HABITS[k].wild * HABITS[k].span;
    // A songbird spans 5.7 there, and an eagle 10.6: a falcon is between the two.
    expect(wings("falcon")).toBeGreaterThan(5.7);
    expect(wings("falcon")).toBeLessThan(10.6);
    // The largest thing that ever flew: about twice the pteranodons (14.5).
    expect(wings("quetzal")).toBeGreaterThan(14.5 * 1.6);
    expect(wings("quetzal")).toBeLessThan(14.5 * 2.4);
  });

  it("is a different animal in each world", () => {
    expect(new Set(Object.values(GUIDE_OF)).size).toBe(3);
  });
});

describe("where it stands", () => {
  it.each(PRESETS.map((p) => p.profile.id))("%s: always on wood, in every tree and on every branch", (id) => {
    load(id);
    for (const a of accountIds()) {
      const tree = getAccountTree(a)!;
      const stands = [...[0, 1, 2, 3].map((spot) => standFor({ at: "tree", accountId: a, spot })), ...tree.limbIds.map((unitId) => standFor({ at: "limb", accountId: a, unitId }))];
      for (const s of stands) {
        expect(s).not.toBeNull();
        expect(offWood(a, s!.point)).toBeLessThan(0.6);
      }
    }
  });

  it.each(PRESETS.map((p) => p.profile.id))("%s: the eagles' nest rests in a fork, and the messenger sleeps in another tree", (id) => {
    load(id);
    const nest = eagleTree()!;
    expect(offWood(nest.id, nest.at)).toBeLessThan(1.2);
    const bed = roost()!;
    const under = accountIds().reduce((x, y) => (accountPosition(x).distanceTo(bed.point) < accountPosition(y).distanceTo(bed.point) ? x : y));
    expect(under).not.toBe(nest.id);
    expect(offWood(under, bed.point)).toBeLessThan(0.6);
  });

  it("is a cave high on a mountain cliff for the one too big for a tree", () => {
    const { mouth, yaw, bed } = lairSite();
    expect(lairSite()).toBe(lairSite());
    expect(mouth.y).toBeGreaterThan(150);
    expect(mountainFactor(mouth.x, mouth.z)).toBeGreaterThan(0);
    // Steep below the sill, rising behind it.
    const out = (d: number) => terrainHeight(mouth.x + Math.sin(yaw) * d, mouth.z + Math.cos(yaw) * d);
    expect(out(-30) - out(30)).toBeGreaterThan(40);
    expect(onLairCliff(bed.point.x, bed.point.z)).toBe(true);
    expect(onLairCliff(mouth.x + 200, mouth.z)).toBe(false);
  });
});

describe("the lookout, where the viewer is brought to talk to it", () => {
  const { mouth, yaw } = lairSite();
  const out = (p: THREE.Vector3) => (p.x - mouth.x) * Math.sin(yaw) + (p.z - mouth.z) * Math.cos(yaw);
  const WORLDS: FaunaId[] = ["modern", "cretaceous", "alien"];

  it.each(KINDS)("%s: waits on the cave's own sill, or just off its lip, at its one true size", (kind) => {
    const place = lookout(kind, HABITS[kind].wild);
    if (HABITS[kind].floats) {
      expect(place.stand).toBeNull();
      expect(out(place.hover!)).toBeGreaterThan(9);
    } else {
      // Stone underfoot: on the sill, level with the mouth, not out in the air.
      const at = place.stand!.point;
      expect(onLairCliff(at.x, at.z)).toBe(true);
      expect(Math.abs(at.y - mouth.y)).toBeLessThan(1);
      expect(out(at)).toBeGreaterThan(0);
      expect(out(at)).toBeLessThan(9.5);
    }
  });

  it.each(KINDS.filter((k) => !HABITS[k].floats))("%s: its feet are on the stone, not in the air above the sill's rounded lip", (kind) => {
    const at = lookout(kind, HABITS[kind].wild).stand!.point;
    const along = (p: THREE.Vector3) => -((p.x - mouth.x) * Math.cos(yaw) - (p.z - mouth.z) * Math.sin(yaw));
    const o = out(at);
    const a = along(at);
    // Rock right under it, and under the ground its feet cover.
    for (const [dO, dA] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
      const top = sillTop(o + dO, a + dA);
      expect(top).not.toBeNull();
      expect(at.y - (mouth.y + top!)).toBeLessThan(0.25);
      expect(at.y - (mouth.y + top!)).toBeGreaterThan(-0.25);
    }
  });

  it.each(KINDS)("%s: the viewer stands inside the cave, on its floor, far enough back to see the whole animal", (kind) => {
    const { eye, subject } = lookout(kind, HABITS[kind].wild);
    expect(out(eye)).toBeLessThan(0);
    expect(out(eye)).toBeGreaterThan(-DEEP + 6);
    expect(eye.y).toBeGreaterThanOrEqual(lookoutFloor(eye.x, eye.z)!);
    // Back far enough that the whole animal fits the frame: about how tall each stands, in its model's units.
    const tall = { falcon: 1.8, quetzal: 5, medusa: 1.7 }[kind] * HABITS[kind].wild;
    expect(eye.distanceTo(subject)).toBeGreaterThan(tall * 2.4);
  });

  it.each(WORLDS)("%s: the camera comes in backwards along its own line of sight, never through the mountain", (fauna) => {
    useWildlifeStore.setState({ fauna });
    for (const aspect of [1.6, 0.46]) {
      const inside = moviePose({ on: "lookout" }, aspect, aspect < 1)!;
      const outside = moviePose({ on: "lookout", outside: 190 }, aspect, aspect < 1)!;
      expect(outside.target.distanceTo(inside.target)).toBeLessThan(1e-6);
      expect(outside.azimuth).toBeCloseTo(inside.azimuth, 9);
      expect(outside.polar).toBeCloseTo(inside.polar, 9);
      const at = new THREE.Vector3();
      for (let d = outside.distance; d <= inside.distance; d += 2) {
        at.setFromSphericalCoords(d, inside.polar, inside.azimuth).add(inside.target);
        // In the open air above the ground, or inside the cave under its roof.
        const floor = lookoutFloor(at.x, at.z);
        if (out(at) < -4) expect(floor).not.toBeNull();
        else expect(at.y).toBeGreaterThan(terrainHeight(at.x, at.z));
      }
    }
  });

  it.each(WORLDS)("%s: the animal stands right of the words on a wide screen, above them on a phone", (fauna) => {
    useWildlifeStore.setState({ fauna });
    const kind = GUIDE_OF[fauna];
    const { subject } = lookout(kind, HABITS[kind].wild);
    for (const [aspect, side, up] of [[1.6, 0.2, -0.3], [0.46, 0, 0.15]] as const) {
      const pose = moviePose({ on: "lookout" }, aspect, aspect < 1)!;
      const camera = new THREE.PerspectiveCamera(38, aspect, 0.1, 5000);
      camera.position.setFromSphericalCoords(pose.distance, pose.polar, pose.azimuth).add(pose.target);
      camera.lookAt(pose.target);
      camera.updateMatrixWorld();
      const ndc = subject.clone().project(camera);
      expect(ndc.x).toBeGreaterThan(side);
      expect(ndc.x).toBeLessThan(0.75);
      expect(ndc.y).toBeGreaterThan(up);
    }
    useWildlifeStore.setState({ fauna: "modern" });
  });

  it("nothing grows or lies on the roof of the cave, where it would hang down inside", () => {
    const { eye } = lookout("quetzal", HABITS.quetzal.wild);
    expect(overCave(eye.x, eye.z)).toBe(true);
    expect(overCave(mouth.x, mouth.z)).toBe(true);
    expect(onLairCliff(eye.x, eye.z)).toBe(true);
    expect(overCave(mouth.x + Math.sin(yaw) * 120, mouth.z + Math.cos(yaw) * 120)).toBe(false);
  });
});

describe("its day", () => {
  const ground: Ground = {
    water: [{ x: 1, y: 0, z: 1 }, { x: 2, y: 0, z: 2 }],
    land: [{ x: 3, y: 0, z: 3 }, { x: 4, y: 0, z: 4 }],
    accounts: ["a", "b", "c", "d"],
    wanted: ["b"],
  };
  const hours = Array.from({ length: 96 }, (_, i) => i / 4);

  it("the Quetzalcoatlus hunts, naps in its cave, hunts again, and sleeps the night", () => {
    const moods = hours.map((h) => moodAt("quetzal", h));
    expect(moods.filter((m, i) => m !== moods[i - 1])).toEqual(["sleep", "hunt", "sleep", "hunt", "sleep"]);
    const nap = hours.filter((h) => h > 9 && h < 17 && moodAt("quetzal", h) === "sleep").length / 4;
    expect(nap).toBeGreaterThanOrEqual(2);
    expect(nap).toBeLessThanOrEqual(3);
  });

  it("the falcon sleeps at night; the medusa is abroad then", () => {
    expect(moodAt("falcon", 23)).toBe("sleep");
    expect(moodAt("falcon", 3)).toBe("sleep");
    expect(moodAt("medusa", 23)).toBe("hunt");
    expect(moodAt("medusa", 3)).toBe("hunt");
  });

  it.each(KINDS)("%s: varied, never the same thing twice running, and fit for the animal", (kind) => {
    const run = (seed: number) => {
      const rng = createRng(seed);
      const acts: FalconFlight[] = [];
      for (let i = 0; i < 200; i++) {
        const act = nextAct(kind, "hunt", ground, rng, acts.at(-1) ?? null);
        expect(act.stay).toBeGreaterThan(0);
        acts.push(act.flight);
      }
      return acts;
    };
    const acts = run(7);
    const twice = acts.filter((f, i) => i > 0 && JSON.stringify(f.to) === JSON.stringify(acts[i - 1].to));
    expect(twice.length).toBeLessThanOrEqual(2);
    acts.forEach((f, i) => i && f.to.at === "strike" && expect(acts[i - 1].to.at).not.toBe("strike"));
    const places = new Set(acts.map((f) => f.to.at));
    expect(places.has("strike")).toBe(true);
    expect(places.has("soar")).toBe(true);
    // Too heavy for a branch.
    expect(places.has("tree")).toBe(HABITS[kind].perches || HABITS[kind].floats);
    expect(run(8)).not.toEqual(acts);
  });

  it("goes home to sleep, and only sits when motion is reduced", () => {
    for (const kind of KINDS) {
      const rng = createRng(3);
      expect(nextAct(kind, "sleep", ground, rng, null)).toMatchObject({ flight: { to: { at: "home" }, eyes: "asleep" } });
      for (let i = 0; i < 40; i++) expect(["tree", "home"]).toContain(nextAct(kind, "hunt", ground, rng, null, true).flight.to.at);
    }
  });
});
