import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  BEATS,
  CALM_SECONDS,
  FINISHED,
  GENESIS_BOOT_SCRIPT,
  GENESIS_SECONDS,
  SHORT_RATE,
  SHORT_START,
  REPLAY_KEY,
  STORAGE_KEY,
  accountGrowth,
  accountScale,
  beatAt,
  calmFrame,
  genesisClock,
  genesisFrame,
  onPaper,
  planGenesis,
  skyOffsetHours,
} from "@/three/genesis/timeline";
import { genesisPath } from "@/three/genesis/genesisCamera";
import { getVolcanoes } from "@/three/genesis/volcanoes";
import { terrainHeight } from "@/three/layout";

describe("genesis: which opening plays", () => {
  const base = { flag: null, settle: false, reducedMotion: false, seen: false };
  it("plays the full film on a first visit and a short one afterwards", () => {
    expect(planGenesis(base)).toBe("full");
    expect(planGenesis({ ...base, seen: true })).toBe("short");
  });
  it("respects reduced motion over everything but an explicit off", () => {
    expect(planGenesis({ ...base, reducedMotion: true })).toBe("calm");
    expect(planGenesis({ ...base, reducedMotion: true, flag: "full" })).toBe("calm");
    expect(planGenesis({ ...base, reducedMotion: true, flag: "off" })).toBe("off");
  });
  it("can be replayed or switched off from the address bar, and stays out of settled screenshots", () => {
    expect(planGenesis({ ...base, seen: true, flag: "full" })).toBe("full");
    expect(planGenesis({ ...base, flag: "short" })).toBe("short");
    expect(planGenesis({ ...base, flag: "off" })).toBe("off");
    expect(planGenesis({ ...base, settle: true })).toBe("off");
  });
  it("plays the full film again when asked from the menu, unless motion is reduced", () => {
    expect(planGenesis({ ...base, seen: true, replay: true })).toBe("full");
    expect(planGenesis({ ...base, seen: true, replay: true, reducedMotion: true })).toBe("calm");
  });

  it("makes the same decision in the pre-paint script", () => {
    const run = (search: string, opts: { seen?: boolean; reduced?: boolean; storageThrows?: boolean; replay?: boolean; noSession?: boolean } = {}) => {
      const doc = { documentElement: { dataset: {} as Record<string, string> } };
      const localStorage = {
        getItem: (k: string) => {
          if (opts.storageThrows) throw new Error("blocked");
          return k === STORAGE_KEY && opts.seen ? "1" : null;
        },
      };
      const matchMedia = () => ({ matches: !!opts.reduced });
      const session = new Map<string, string>(opts.replay ? [[REPLAY_KEY, "1"]] : []);
      const sessionStorage = {
        getItem: (k: string) => {
          if (opts.noSession) throw new Error("blocked");
          return session.get(k) ?? null;
        },
        removeItem: (k: string) => session.delete(k),
      };
      new Function("location", "localStorage", "sessionStorage", "matchMedia", "document", GENESIS_BOOT_SCRIPT)({ search }, localStorage, sessionStorage, matchMedia, doc);
      return { mode: doc.documentElement.dataset.genesis, left: session.size };
    };
    for (const seen of [false, true])
      for (const reduced of [false, true])
        for (const flag of [null, "full", "short", "off"])
          for (const settle of [false, true]) {
            const search = "?" + [flag ? `genesis=${flag}` : "", settle ? "settle=1" : ""].filter(Boolean).join("&");
            for (const replay of [false, true]) expect(run(search, { seen, reduced, replay }).mode).toBe(planGenesis({ flag, settle, reducedMotion: reduced, seen, replay }));
          }
    // Blocked storage: the visitor simply sees the film.
    expect(run("", { storageThrows: true }).mode).toBe("full");
    // A replay is used up by the reload it was set for, and blocked session storage changes nothing.
    expect(run("", { seen: true, replay: true })).toEqual({ mode: "full", left: 0 });
    expect(run("", { seen: true, noSession: true }).mode).toBe("short");
  });
});

describe("genesis: the film", () => {
  const frames = Array.from({ length: GENESIS_SECONDS * 20 + 1 }, (_, i) => genesisFrame(i / 20));

  it("opens on white space with nothing built", () => {
    const f = genesisFrame(0);
    expect(f.veil).toBe(1);
    for (const k of ["plates", "rise", "soil", "life", "water", "rocks", "flowers", "grass", "ferns", "forest"] as const) expect(f[k]).toBe(0);
    expect(accountGrowth(0, 0)).toBe(0);
    expect(onPaper(f)).toBe(true);
  });

  it("ends exactly on the finished territory", () => {
    expect(genesisFrame(GENESIS_SECONDS)).toEqual(FINISHED);
    for (let i = 0; i < 8; i++) expect(accountGrowth(GENESIS_SECONDS, i)).toBe(1);
    expect(calmFrame(CALM_SECONDS)).toEqual(FINISHED);
  });

  it("only ever builds: nothing that has appeared goes away again", () => {
    for (const k of ["plates", "rise", "soil", "life", "water", "rocks", "flowers", "grass", "ferns", "forest", "ownSky", "wildlife"] as const) {
      for (let i = 1; i < frames.length; i++) expect(frames[i][k], `${k} at ${i / 20}s`).toBeGreaterThanOrEqual(frames[i - 1][k]);
    }
    for (let i = 1; i < frames.length; i++) expect(frames[i].veil).toBeLessThanOrEqual(frames[i - 1].veil);
  });

  it("keeps every value in range", () => {
    for (const f of frames) for (const v of Object.values(f)) expect(v >= 0 && v <= 1).toBe(true);
  });

  it("runs in nature's order", () => {
    const first = (k: keyof typeof FINISHED) => frames.findIndex((f) => f[k] > 0) / 20;
    const done = (k: keyof typeof FINISHED) => frames.findIndex((f) => f[k] >= 1) / 20;
    expect(first("plates")).toBeLessThan(first("rise"));
    expect(done("plates")).toBeLessThan(first("erupt"));
    expect(first("erupt")).toBeLessThan(first("soil"));
    // Life on land in the order the fossil record gives: a green film (mosses), ferns, the
    // first forests, then flowers, then grass, and last the flowering account trees.
    expect(first("soil")).toBeLessThan(first("life"));
    expect(first("life")).toBeLessThan(first("ferns"));
    expect(first("ferns")).toBeLessThan(first("forest"));
    expect(first("forest")).toBeLessThan(first("flowers"));
    expect(first("flowers")).toBeLessThan(first("grass"));
    expect(first("grass")).toBeLessThan(frames.findIndex((_, i) => accountGrowth(i / 20, 0) > 0) / 20);
    // The fire is out and the ranges are standing before anything grows.
    expect(done("rise")).toBeLessThan(first("life"));
    const lastFire = frames.length - 1 - [...frames].reverse().findIndex((f) => f.erupt > 0 || f.heat > 0);
    expect(lastFire / 20).toBeLessThan(first("ferns"));
  });

  it("grows the flagship first and the other accounts one at a time, all done before the end", () => {
    const start = (i: number) => frames.findIndex((_, k) => accountGrowth(k / 20, i) > 0) / 20;
    for (let i = 1; i < 8; i++) expect(start(i)).toBeGreaterThan(start(i - 1));
    expect(accountGrowth(GENESIS_SECONDS - 1, 7)).toBe(1);
    expect(accountScale(0)).toBe(0);
    expect(accountScale(1)).toBe(1);
    // A little past full size on the way, never wildly.
    const peak = Math.max(...Array.from({ length: 101 }, (_, i) => accountScale(i / 100)));
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1.2);
  });

  it("is short enough not to outstay its welcome", () => {
    expect(GENESIS_SECONDS).toBeGreaterThanOrEqual(15);
    expect(GENESIS_SECONDS).toBeLessThanOrEqual(30);
    const short = genesisClock("short");
    expect((short.end - short.start) / short.rate).toBeLessThan(8);
    expect(short).toMatchObject({ start: SHORT_START, rate: SHORT_RATE });
    expect(CALM_SECONDS).toBeLessThan(9);
    expect(genesisClock("off").start).toBe(genesisClock("off").end);
  });

  it("starts a returning visitor on finished ground with the forest still to come", () => {
    const f = genesisFrame(SHORT_START);
    expect(f.veil).toBe(0);
    expect(f.rise).toBe(1);
    expect(f.erupt).toBe(0);
    expect(f.heat).toBe(0);
    expect(f.forest).toBe(0);
    expect(accountGrowth(SHORT_START, 0)).toBe(0);
  });
});

describe("genesis: the chapters", () => {
  it("is a wordless time-lapse: its chapters carry no lines to show", () => {
    for (const b of BEATS) expect(Object.keys(b).sort()).toEqual(["from", "id", "to"]);
  });
  it("runs its chapters in order and ends on the accounts rising", () => {
    for (let i = 1; i < BEATS.length; i++) expect(BEATS[i].from).toBeGreaterThan(BEATS[i - 1].to);
    expect(beatAt("full", 1)).toBe("space");
    expect(beatAt("full", 10)).toBe("fire");
    expect(beatAt("full", GENESIS_SECONDS - 0.1)).toBe("greeting");
    expect(beatAt("off", 5)).toBeNull();
  });
  it("leaves the greeting up long enough to read", () => {
    const greeting = BEATS.find((b) => b.id === "greeting")!;
    expect(greeting.to - greeting.from).toBeGreaterThan(6);
    expect((GENESIS_SECONDS - SHORT_START) / SHORT_RATE).toBeGreaterThan(5);
    expect(beatAt("short", SHORT_START)).toBe("greeting");
    expect(beatAt("calm", 3)).toBe("greeting");
  });
  it("greets a reduced-motion visitor only once the white has cleared", () => {
    expect(beatAt("calm", 0.5)).toBeNull();
    const t = Array.from({ length: 100 }, (_, i) => i / 10).find((s) => beatAt("calm", s) === "greeting")!;
    expect(onPaper(calmFrame(t))).toBe(false);
  });
});

describe("genesis: the sky", () => {
  it("builds the world in daylight whatever the hour, then lands on the visitor's own", () => {
    for (let h = 0; h < 24; h += 0.5) {
      const build = (h + skyOffsetHours(h, 0) + 24) % 24;
      expect(build, `built at ${build} for ${h}`).toBeGreaterThanOrEqual(7);
      expect(build).toBeLessThanOrEqual(13.5);
      expect(skyOffsetHours(h, 1)).toBeCloseTo(0);
      // The short way round.
      expect(Math.abs(skyOffsetHours(h, 0))).toBeLessThanOrEqual(12);
    }
  });
});

describe("genesis: the camera", () => {
  const overview = { target: new THREE.Vector3(-125, 105, -200), distance: 1290, polar: 1.45, azimuth: 0.05 };
  const flagshipXZ = [-60, -120];
  const flagship = new THREE.Vector3(flagshipXZ[0], terrainHeight(flagshipXZ[0], flagshipXZ[1]), flagshipXZ[1]);
  const hero = { target: flagship.clone().add(new THREE.Vector3(0, 80, 0)), distance: 330, polar: 1.56, azimuth: 0.6 };
  const path = genesisPath({ overview, hero, flagship });
  const pos = new THREE.Vector3();
  const target = new THREE.Vector3();

  it("ends exactly on the overview the app rests at", () => {
    path.sample(GENESIS_SECONDS, pos, target);
    const want = new THREE.Vector3().setFromSphericalCoords(overview.distance, overview.polar, overview.azimuth).add(overview.target);
    expect(pos.distanceTo(want)).toBeLessThan(0.01);
    expect(target.distanceTo(overview.target)).toBeLessThan(0.01);
  });

  it("passes through every key", () => {
    for (const k of path.keys) {
      path.sample(k.t, pos, target);
      expect(target.distanceTo(k.target)).toBeLessThan(0.01);
    }
  });

  it("never dips into the ground and never jumps", () => {
    const prev = new THREE.Vector3();
    for (let i = 0; i <= GENESIS_SECONDS * 60; i++) {
      const t = i / 60;
      path.sample(t, pos, target);
      expect(pos.y, `height at ${t}s`).toBeGreaterThanOrEqual(terrainHeight(pos.x, pos.z) + 2.3);
      // A sixtieth of a second never moves the camera far (the drop from the ranges is the fastest part).
      if (i > 0) expect(pos.distanceTo(prev), `step at ${t}s`).toBeLessThan(25);
      prev.copy(pos);
    }
  });

  it("comes to rest in the glade, close to the ground, while the first ferns and saplings come up", () => {
    path.sample(14.5, pos, target);
    expect(pos.distanceTo(flagship)).toBeLessThan(40);
    expect(pos.y - terrainHeight(pos.x, pos.z)).toBeLessThan(15);
  });
});

describe("genesis: the volcanoes", () => {
  it("are three separate peaks in the ranges behind the valley", () => {
    const v = getVolcanoes();
    expect(v).toHaveLength(3);
    for (const p of v) {
      expect(p.z).toBeLessThan(-600);
      expect(p.y).toBeCloseTo(terrainHeight(p.x, p.z), 3);
    }
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.hypot(v[i].x - v[j].x, v[i].z - v[j].z)).toBeGreaterThan(600);
  });
});

describe("genesis: land rises out of the sea", () => {
  it("starts with all the ground under water, breaches as ranges first, keeps the sea in the basin, then drains it", async () => {
    const { genesisFrame, seaLevel, SEA_DRAINED } = await import("@/three/genesis/timeline");
    const { genesisGroundY } = await import("@/three/genesis/genesisState");
    const peak = { x: 0, z: 0, y: 0 };
    let floor = { x: 0, z: 0, y: Infinity };
    for (let x = -1400; x <= 1400; x += 100)
      for (let z = -1400; z <= 1400; z += 100) {
        const y = terrainHeight(x, z);
        if (y > peak.y) Object.assign(peak, { x, z, y });
        if (y < floor.y) floor = { x, z, y };
      }
    const ground = (p: { x: number; z: number; y: number }, t: number) => genesisGroundY(p.x, p.z, p.y, genesisFrame(t));
    const sea = (t: number) => seaLevel(genesisFrame(t).sea);
    // On the sea floor at first: even the highest ground is under water.
    expect(ground(peak, 1)).toBeLessThan(sea(1));
    // The ranges come through the surface while the valley floor is still under the sea.
    const breach = (p: typeof peak) => {
      for (let t = 0; t <= 20; t += 0.05) if (ground(p, t) > sea(t)) return t;
      return Infinity;
    };
    expect(breach(peak)).toBeLessThan(breach(floor));
    // The sea finally drains below everything, and the ground ends where it belongs.
    expect(seaLevel(0)).toBe(SEA_DRAINED);
    expect(SEA_DRAINED).toBeLessThan(floor.y);
    expect(ground(peak, 40)).toBeCloseTo(peak.y, 6);
  });
});
