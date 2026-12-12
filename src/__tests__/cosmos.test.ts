import { describe, expect, it } from "vitest";
import { COSMOS_CHAPTERS, COSMOS_OCEAN, COSMOS_SECONDS, COSMOS_UNIFORMS, EARTH_TILT_DEG, KNOCKED_TILT_DEG, MOON_SIZE, ROCHE_LIMIT, THEIA_HITS, THEIA_SIZE, cosmosFlags, cosmosFrame, zoomAt } from "@/three/genesis/cosmos";
import { COSMOS_FRAG } from "@/three/genesis/cosmosShader";
import { genesisFrame } from "@/three/genesis/timeline";

const frames = Array.from({ length: Math.round(COSMOS_SECONDS * 30) + 1 }, (_, i) => ({ t: i / 30, f: cosmosFrame(i / 30) }));
const first = (pick: (f: ReturnType<typeof cosmosFrame>) => number) => frames.find((x) => pick(x.f) > 0.01)!.t;

describe("the prologue: from the Big Bang to the young Earth", () => {
  it("is a quick time-lapse, under twenty seconds, with no words", () => {
    expect(COSMOS_SECONDS).toBeGreaterThan(12);
    expect(COSMOS_SECONDS).toBeLessThan(20);
    // Nothing is written on screen: the shader draws no text, and the chapters are data for the README and tests.
    expect(COSMOS_FRAG).not.toMatch(/text|font/i);
  });

  it("tells the story in the order it happened, each chapter further from the beginning of time", () => {
    for (let i = 1; i < COSMOS_CHAPTERS.length; i++) {
      expect(COSMOS_CHAPTERS[i].at).toBeGreaterThan(COSMOS_CHAPTERS[i - 1].at);
      expect(COSMOS_CHAPTERS[i].yearsAgo).toBeLessThanOrEqual(COSMOS_CHAPTERS[i - 1].yearsAgo);
    }
    const years = (id: string) => COSMOS_CHAPTERS.find((c) => c.id === id)!.yearsAgo;
    // The published figures: the universe 13.8 billion years old, the Sun 4.57, Theia ~4.5, oceans by ~4.4.
    expect(years("bang")).toBeCloseTo(13.8e9, -8);
    expect(years("sun")).toBeCloseTo(4.57e9, -7);
    expect(years("theia")).toBeLessThan(years("sun"));
    expect(years("oceans")).toBeLessThan(years("theia"));
    // The first stars within ~200 million years, and galaxies by ~300 million (Webb's confirmed galaxies at 280–300 million).
    expect(13.8e9 - years("stars")).toBeLessThanOrEqual(200e6);
    expect(13.8e9 - years("galaxies")).toBeLessThanOrEqual(300e6);
    // The Moon-forming impact 70–120 million years after the Sun, oceans by 4.4 billion years ago.
    expect(years("sun") - years("theia")).toBeGreaterThanOrEqual(60e6);
    expect(years("sun") - years("theia")).toBeLessThanOrEqual(120e6);
    expect(years("oceans")).toBeGreaterThanOrEqual(4.4e9);
  });

  it("goes point, expansion, fog clearing, web, stars, galaxies, Milky Way, Sun, planets, Theia, Moon, crust, oceans, sea", () => {
    const order = [
      first((f) => f.spark),
      first((f) => f.fog),
      first((f) => f.afterglow),
      first((f) => f.web),
      first((f) => f.stars),
      first((f) => f.galaxies),
      first((f) => f.galaxyAim),
      first((f) => f.spiral),
      first((f) => f.nursery),
      first((f) => f.collapse),
      first((f) => f.jets),
      first((f) => f.sun),
      first((f) => f.swarm),
      first((f) => f.giants),
      first((f) => f.rocky),
      first((f) => f.theia),
      first((f) => f.ring),
      first((f) => f.moon),
      first((f) => f.crust),
      first((f) => f.oceans),
      first((f) => f.descent),
    ];
    for (let i = 1; i < order.length; i++) expect(order[i], `step ${i}`).toBeGreaterThan(order[i - 1]);
  });

  it("clears the fog before the first stars: light runs free first (recombination), then the dark ages", () => {
    const clear = frames.find((x) => x.t > 2 && x.f.fog < 0.01)!.t;
    expect(clear).toBeLessThanOrEqual(first((f) => f.stars));
  });

  it("has Theia strike before the Moon forms, and leaves the Earth tipped over and spinning fast; then the Moon draws away, the day lengthens and the tilt settles to 23.4 degrees", () => {
    expect(first((f) => f.moon)).toBeGreaterThan(THEIA_HITS);
    expect(cosmosFrame(THEIA_HITS - 0.1).tilt).toBe(0);
    const deg = (t: number) => (cosmosFrame(t).tilt * 180) / Math.PI;
    expect(Math.max(...frames.map((x) => (x.f.tilt * 180) / Math.PI))).toBeCloseTo(KNOCKED_TILT_DEG, 3);
    expect(deg(COSMOS_SECONDS)).toBeCloseTo(EARTH_TILT_DEG, 6);
    const rate = (t: number) => (cosmosFrame(t + 0.2).spin - cosmosFrame(t).spin) / 0.2;
    expect(rate(THEIA_HITS + 0.6)).toBeGreaterThan(rate(THEIA_HITS - 1) * 3);
    expect(rate(16.6)).toBeLessThan(rate(THEIA_HITS + 0.6));
    // Tides: the debris ring lies inside the Roche limit, where a moon would be torn apart; the Moon gathers just outside it and draws away.
    expect(ROCHE_LIMIT).toBeCloseTo(2.9, 1);
    const born = frames.find((x) => x.f.moon > 0.01)!.f.moonOrbit;
    expect(born).toBeGreaterThan(ROCHE_LIMIT);
    expect(cosmosFrame(COSMOS_SECONDS).moonOrbit).toBeGreaterThan(born);
    expect(COSMOS_FRAG).toMatch(/rr - 2\.0\)/);
    // True sizes against the Earth: Theia about Mars, the Moon a little over a quarter.
    expect(THEIA_SIZE).toBeCloseTo(0.53, 2);
    expect(MOON_SIZE).toBeCloseTo(0.273, 3);
    expect(COSMOS_FRAG).toContain("0.53");
    expect(COSMOS_FRAG).toContain("0.273");
  });

  it("cools the Earth before the oceans form, and the oceans before the fall to the sea", () => {
    expect(first((f) => f.oceans)).toBeGreaterThan(first((f) => f.crust));
    expect(first((f) => f.descent)).toBeGreaterThan(first((f) => f.oceans));
  });

  it("keeps every value in range and never jumps between frames", () => {
    const unit = ["spark", "bang", "heat", "fog", "afterglow", "web", "stars", "galaxies", "spiral", "galaxyAim", "deep", "system", "nursery", "collapse", "jets", "sun", "disk", "swarm", "giants", "rocky", "clear", "earth", "theia", "ring", "moon", "axis", "crust", "bombard", "clouds", "oceans", "descent", "settle"] as const;
    for (const { f } of frames) for (const k of unit) expect(f[k] >= 0 && f[k] <= 1, k).toBe(true);
    for (let i = 1; i < frames.length; i++) {
      for (const k of unit) {
        if (k === "theia") continue; // Theia is gone the instant it strikes.
        expect(Math.abs(frames[i].f[k] - frames[i - 1].f[k]), `${k} at ${frames[i].t}`).toBeLessThan(0.2);
      }
    }
  });

  it("hands one picture to the next: the layers overlap as they cross, and it ends on the flat sea", () => {
    for (const { f } of frames) expect(f.deep + f.system + f.earth, "something is always on screen").toBeGreaterThan(0.6);
    const end = cosmosFrame(COSMOS_SECONDS);
    expect(end.settle).toBe(1);
    expect(end.earth).toBe(1);
    // The film it hands over to starts on that same sea, under the veil.
    expect(genesisFrame(0).veil).toBe(1);
    expect(COSMOS_OCEAN).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("is one unbroken shot: the camera never stops or backs off from the first galaxies to the sea, and changes speed smoothly", () => {
    const from = 4.6;
    let lastSpeed = 0;
    for (let t = from; t <= COSMOS_SECONDS - 0.02; t += 0.02) {
      const speed = (zoomAt(t + 0.02) - zoomAt(t)) / 0.02;
      expect(speed, `moving at ${t.toFixed(2)}`).toBeGreaterThan(0.005);
      if (t > from) expect(Math.abs(speed - lastSpeed), `no jolt at ${t.toFixed(2)}`).toBeLessThan(0.1);
      lastSpeed = speed;
    }
  });

  it("hands over where the pictures match: deep into the galaxy at the cloud, and onto the Earth at the size the Earth picture starts at", () => {
    const cross = (a: number, b: number) => (a + b) / 2;
    // The galaxy picture has dived to ~20-30 times the screen by the time the cloud takes over.
    const gs = cosmosFrame(cross(8.7, 9.5)).galaxySize;
    expect(gs).toBeGreaterThan(15);
    expect(gs).toBeLessThan(40);
    // The cloud fills about the screen as it crosses in, and the Earth is the same size in both of the pictures that share it.
    expect(cosmosFrame(9.2).systemZoom).toBeCloseTo(1, 1);
    const earthR = 0.006 * cosmosFrame(cross(13.0, 13.5)).systemZoom;
    expect(earthR).toBeGreaterThan(0.08);
    expect(earthR).toBeLessThan(0.14);
    // While the Moon forms the camera all but holds: the Moon, ~3-4 Earth radii out, stays on a phone held upright (half-width 0.5).
    const most = Math.max(...frames.filter((x) => x.f.moon > 0.01 && x.f.descent < 0.01).map((x) => 0.006 * x.f.systemZoom * x.f.moonOrbit));
    expect(most).toBeLessThan(0.5);
    // Then the fall: far down to the sea surface.
    expect(0.006 * cosmosFrame(COSMOS_SECONDS).systemZoom).toBeGreaterThan(15);
  });

  it("feeds the shader every value it declares", () => {
    for (const [u, key] of Object.entries(COSMOS_UNIFORMS)) {
      expect(COSMOS_FRAG, u).toMatch(new RegExp(`\\b${u}\\b`));
      expect(key in cosmosFrame(1), key).toBe(true);
    }
    const declared = [...COSMOS_FRAG.matchAll(/uniform float ([^;]+);/g)].flatMap((m) => m[1].split(",").map((x) => x.trim()));
    for (const u of declared) if (u !== "uT") expect(COSMOS_UNIFORMS[u], u).toBeDefined();
  });

  it("can be held for stills or left out", () => {
    expect(cosmosFlags("?cosmosAt=9")).toEqual({ off: false, hold: 9 });
    expect(cosmosFlags("?cosmosAt=99").hold).toBe(COSMOS_SECONDS);
    expect(cosmosFlags("?cosmos=off").off).toBe(true);
    expect(cosmosFlags("?genesisAt=12").off).toBe(true);
    expect(cosmosFlags("").off).toBe(false);
  });
});
