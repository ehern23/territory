import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { useExploreStore } from "@/store/useExploreStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { terrainHeight, RIVERS } from "@/three/layout";
import { feedingDoe, hoof } from "@/three/wildlife/doe";
import { DOE } from "@/three/wildlife/species";
import { trailAt, waterAtEar, updateTrail } from "@/audio/trail";
import { playWingbeat, useSoundStore } from "@/audio/sound";

const start = useExploreStore.getState();
const reduced = useTerritoryStore.getState().reducedMotion;
afterEach(() => {
  useExploreStore.setState(start);
  useTerritoryStore.setState({ reducedMotion: reduced });
});

function encounter() {
  const home = new THREE.Vector3(40, 0, 40);
  const camera = new THREE.PerspectiveCamera();
  const drive = feedingDoe(home, 0, 11);
  function at(distance: number, seconds: number) {
    camera.position.set(40, terrainHeight(40, 74 + distance) + 2, 74 + distance);
    const ctx = { dt: 1 / 60, camera, target: home };
    for (let i = 1; i < seconds * 60; i++) drive(ctx);
    return { ...drive(ctx) };
  }
  return at;
}

describe("flagship glade", () => {
  it("ignores scenic cameras and flight, watches a walker, withdraws, then feeds again", () => {
    const at = encounter();
    const rest = at(3, 2);
    expect(rest.graze).toBeGreaterThan(0.9);
    useExploreStore.setState({ active: true, flying: true });
    expect(at(3, 2).graze).toBeGreaterThan(0.9);
    useExploreStore.setState({ flying: false });
    const alert = at(12, 1);
    expect(alert.graze).toBeLessThan(0.05);
    expect(Math.abs(alert.gaze!)).toBeGreaterThan(0.7);
    expect(alert.speed).toBe(0);
    const moving = at(6, 1);
    expect(moving.speed).toBeGreaterThan(1);
    expect(moving.x).toBeGreaterThan(rest.x);
    expect(at(55, 2).graze).toBeLessThan(0.05);
    const grazing = at(55, 6);
    expect(grazing.speed).toBe(0);
    expect(grazing.graze).toBeGreaterThan(0.85);
    expect(Math.hypot(grazing.x - rest.x, grazing.z - rest.z)).toBeGreaterThan(10);
    const returned = at(55, 20);
    expect(Math.hypot(returned.x - rest.x, returned.z - rest.z)).toBeLessThan(0.5);
  });

  it("keeps the doe in place under reduced motion", () => {
    useExploreStore.setState({ active: true, flying: false });
    useTerritoryStore.setState({ reducedMotion: true });
    const p = encounter()(5, 6);
    expect([p.x, p.z, p.speed]).toEqual([44, 74, 0]);
  });

  it("keeps the hoof planted through stance and lifts it on the return", () => {
    const rig = DOE.build();
    for (const leg of rig.legs) {
      const hip = leg.at[1] - 0.09;
      const lower = leg.at[1] - leg.knee;
      for (const t of [0.1, 0.3, 0.48, 0.775]) {
        const { shoulder, knee } = hoof(t * Math.PI * 2, DOE.gait.stride, 1, hip, leg.knee, lower, leg.fold);
        const height = hip - Math.cos(shoulder) * leg.knee - Math.cos(shoulder + knee) * lower;
        const reach = -Math.sin(shoulder) * leg.knee - Math.sin(shoulder + knee) * lower;
        if (t < 0.55) {
          expect(height).toBeCloseTo(0, 5);
          expect(reach + t * DOE.gait.stride).toBeCloseTo(0.275 * DOE.gait.stride, 5);
        } else expect(height).toBeGreaterThan(0.1);
      }
    }
  });
});

describe("trail acoustics", () => {
  it("reverses the bank in stereo on turning and fades it with height", () => {
    const right = waterAtEar(20, 0, 12, 0, 0);
    expect(right.pan).toBeGreaterThan(0);
    expect(waterAtEar(20, 0, 12, Math.PI, 0).pan).toBeCloseTo(-right.pan);
    expect(waterAtEar(20, 0, 12, 0, 60).level).toBe(0);
    const mid = RIVERS[0].path[100];
    expect(trailAt(mid.x, mid.y, 0, 0).surface).toBe("water");
  });

  it("does not start audio on movement or wingbeats while muted", () => {
    updateTrail(40, 90, 1, 0, true, 0.05);
    playWingbeat(2, 0);
    expect(useSoundStore.getState().on).toBe(false);
  });
});
