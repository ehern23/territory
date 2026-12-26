import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BANG_AT, COSMOS_CHAPTERS, COSMOS_OCEAN, COSMOS_SECONDS, COSMOS_UNIFORMS, EARTH_IN_SYSTEM, EARTH_PLACE, EARTH_TILT_DEG, GALAXY_IN_WEB, KNOCKED_TILT_DEG, MOON_SIZE,
  ROCHE_LIMIT, SUN_AT, SUN_PLACE, SYSTEM_IN_GALAXY, THEIA_COMES, THEIA_HITS, THEIA_SIZE, cosmosCamera, cosmosFlags, cosmosFrame, heightAt, type V3,
} from "@/three/genesis/cosmos";
import * as shaders from "@/three/genesis/cosmosShader";
import { HIT_AT, easedScale, filmSize, lensFor, moonAt, theiaAt } from "@/three/genesis/renderer";
import { genesisFrame } from "@/three/genesis/timeline";

/** Every pass, as one text. */
const GLSL = Object.values(shaders).filter((x): x is string => typeof x === "string").join("\n");
const length = (v: V3) => Math.hypot(...v);
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const frames = Array.from({ length: Math.round(COSMOS_SECONDS * 30) + 1 }, (_, i) => ({ t: i / 30, f: cosmosFrame(i / 30) }));
const first = (pick: (f: ReturnType<typeof cosmosFrame>) => number) => frames.find((x) => pick(x.f) > 0.01)!.t;

describe("the prologue: from the Big Bang to the young Earth", () => {
  it("is a time-lapse of about half a minute, long enough to watch each thing form, with no words", () => {
    expect(COSMOS_SECONDS).toBeGreaterThan(26);
    expect(COSMOS_SECONDS).toBeLessThanOrEqual(34);
    // Nothing is written on screen: the shader draws no text, and the chapters are data for the README and tests.
    expect(GLSL.replace(/texture\w*|\w*texel\w*/gi, "")).not.toMatch(/text|font/i);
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

  it("goes point, expansion, web, stars, galaxy, cloud, collapse, disk, jets, planets, Sun, Theia, Moon, crust, oceans", () => {
    const order = [
      first((f) => f.spark),
      first((f) => f.fog),
      first((f) => f.gather),
      first((f) => f.stars),
      first((f) => f.galaxyLight),
      first((f) => f.galaxy),
      first((f) => f.nursery),
      first((f) => f.collapse),
      first((f) => f.proto),
      first((f) => f.disk),
      first((f) => f.jets),
      // The giants gather while the gas is still there; the rocky planets take far longer.
      first((f) => f.giants),
      first((f) => f.swarm),
      first((f) => f.sun),
      first((f) => f.clear),
      first((f) => f.rocky),
      first((f) => f.theia),
      first((f) => f.ring),
      first((f) => f.crust),
      first((f) => f.moon),
      first((f) => f.clouds),
      first((f) => f.oceans),
    ];
    for (let i = 1; i < order.length; i++) expect(order[i], `step ${i}`).toBeGreaterThan(order[i - 1]);
    // And each chapter's time is when its picture is there.
    const at = (id: string) => COSMOS_CHAPTERS.find((c) => c.id === id)!.at;
    expect(at("bang")).toBe(BANG_AT);
    expect(at("sun")).toBe(SUN_AT);
    expect(cosmosFrame(at("web")).gather).toBeGreaterThan(0);
    expect(cosmosFrame(at("oceans") + 0.1).oceans).toBeGreaterThan(0);
  });

  it("clears the fog before the first stars: light runs free first (recombination), then the dark ages", () => {
    // The fog is all but gone as the first of them show, and gone long before they are out.
    expect(cosmosFrame(first((f) => f.stars)).fog).toBeLessThan(0.02);
    expect(cosmosFrame(5.3).fog).toBe(0);
    expect(cosmosFrame(5.3).stars).toBeLessThan(0.1);
  });

  it("has Theia strike before the Moon forms, and leaves the Earth tipped over and spinning fast; then the Moon draws away, the day lengthens and the tilt settles to 23.4 degrees", () => {
    expect(first((f) => f.moon)).toBeGreaterThan(THEIA_HITS);
    expect(cosmosFrame(THEIA_HITS - 0.1).tilt).toBe(0);
    const deg = (t: number) => (cosmosFrame(t).tilt * 180) / Math.PI;
    expect(Math.max(...frames.map((x) => (x.f.tilt * 180) / Math.PI))).toBeCloseTo(KNOCKED_TILT_DEG, 3);
    expect(deg(COSMOS_SECONDS)).toBeCloseTo(EARTH_TILT_DEG, 6);
    const rate = (t: number) => (cosmosFrame(t + 0.2).spin - cosmosFrame(t).spin) / 0.2;
    expect(rate(THEIA_HITS + 0.6)).toBeGreaterThan(rate(THEIA_HITS - 1) * 3);
    expect(rate(COSMOS_SECONDS - 0.5)).toBeCloseTo(0, 6);
    expect(rate(27)).toBeLessThan(rate(THEIA_HITS + 0.6));
    // Tides: the debris ring lies inside the Roche limit, where a moon would be torn apart; the Moon gathers just outside it and draws away.
    expect(ROCHE_LIMIT).toBeCloseTo(2.9, 1);
    const born = frames.find((x) => x.f.moon > 0.01)!.f.moonOrbit;
    expect(born).toBeGreaterThan(ROCHE_LIMIT);
    expect(cosmosFrame(COSMOS_SECONDS).moonOrbit).toBeGreaterThan(born);
    // The widest orbit the debris is caught in (1.35 + 1.4) is inside it.
    expect(GLSL).toContain("float r = 1.35 + 1.4 * power(k.x, 0.75);");
    expect(1.35 + 1.4).toBeLessThan(ROCHE_LIMIT);
    // True sizes against the Earth: Theia about Mars, the Moon a little over a quarter.
    expect(THEIA_SIZE).toBeCloseTo(0.53, 2);
    expect(MOON_SIZE).toBeCloseTo(0.273, 3);
    expect(GLSL).toContain(THEIA_SIZE.toFixed(6));
    expect(GLSL).toContain(MOON_SIZE.toFixed(6));
  });

  it("has Theia come in and touch the Earth exactly when it strikes, from the lit side of the picture, and never jump", () => {
    const sunward: V3 = [-EARTH_PLACE[0], -EARTH_PLACE[1], -EARTH_PLACE[2]];
    expect(length(theiaAt(THEIA_HITS))).toBeCloseTo(1.5, 2);
    expect(length(theiaAt(THEIA_HITS))).toBeLessThan(1 + THEIA_SIZE);
    // On the Sun's side of the picture, so its lit face is seen as it comes.
    const { right, earth } = cosmosCamera(THEIA_HITS);
    expect(dot(theiaAt(THEIA_HITS - 2), right) * dot(sunward, right)).toBeGreaterThan(0);
    expect(length(earth)).toBeGreaterThan(1);
    expect(length(HIT_AT)).toBeCloseTo(1, 6);
    for (let t = 20; t < THEIA_HITS + 2; t += 1 / 60) {
      if (t < THEIA_HITS - 1 / 60) expect(length(theiaAt(t))).toBeGreaterThan(length(theiaAt(t + 1 / 60)));
      expect(length(sub(theiaAt(t + 1 / 60), theiaAt(t))), `Theia at ${t.toFixed(2)}`).toBeLessThan(0.3);
    }
    // It is still moving fast as it strikes: nothing slows down on the way into a planet.
    const speed = length(sub(theiaAt(THEIA_HITS - 1 / 60), theiaAt(THEIA_HITS - 2 / 60))) * 60;
    expect(speed).toBeGreaterThan(1.5);
  });

  it("brings Theia in from outside the picture on every shape of screen: it never appears in front of the Earth", () => {
    for (const [w, h] of [[5120, 1440], [3440, 1440], [1920, 1080], [1440, 900], [1024, 768], [1000, 1000], [768, 1024], [390, 844], [360, 640]]) {
      const lens = lensFor(w, h);
      const seen = (t: number) => {
        const c = cosmosCamera(t);
        const m = sub(theiaAt(t), c.earth);
        const z = dot(m, c.forward);
        const reach = (at: number, half: number) => Math.abs(at) - THEIA_SIZE < z * lens * half;
        return z > 0 && reach(dot(m, c.right), Math.max(1, w / h)) && reach(dot(m, c.up), Math.max(1, h / w));
      };
      expect(cosmosFrame(THEIA_COMES).theia).toBe(0);
      // With a margin either side, so that rounding or a late frame cannot let it pop in.
      for (const t of [-0.1, 0, 0.1]) expect(seen(THEIA_COMES + t), `${w}x${h}: out of sight when first drawn`).toBe(false);
      let entered = 0;
      for (let t = THEIA_COMES; t <= THEIA_HITS; t += 1 / 60) {
        if (!entered && seen(t)) entered = t;
        // Once in, it stays in.
        if (entered) expect(seen(t), `${w}x${h} at ${t.toFixed(2)}`).toBe(true);
      }
      // Long enough in sight to be watched coming.
      expect(THEIA_HITS - entered, `${w}x${h}`).toBeGreaterThan(0.9);
      expect(entered).toBeGreaterThan(THEIA_COMES);
    }
  });

  it("never raises a number that may be negative to a power, which some graphics chips draw as black squares", () => {
    // Only the guarded helpers may call pow(), and every pass that hands light on makes sure it is a number.
    const raw = [...GLSL.matchAll(/^.*(?<![\w.])pow\(.*$/gm)].map((m) => m[0].trim());
    expect(new Set(raw)).toEqual(new Set([
      "float power(float x, float y) { return pow(max(x, 0.0), y); }",
      "vec3 power(vec3 x, vec3 y) { return pow(max(x, vec3(0.0)), y); }",
    ]));
    // A square of something that can be negative must not go through power(), which would make it nothing.
    expect(GLSL).not.toMatch(/power\(\([^()]* - [^()]*\) \/ [\d.]+, 2\.0\)/);
    for (const pass of ["WEB_FRAG", "GALAXY_FRAG", "CLOUD_FRAG", "SPACE_FRAG", "EARTH_FRAG", "POINT_FRAG"] as const) {
      expect(shaders[pass], pass).toMatch(/o = vec4\(sound\(/);
    }
  });

  it("cools the Earth before the oceans form, and the oceans before the fall to the sea", () => {
    expect(first((f) => f.oceans)).toBeGreaterThan(first((f) => f.crust));
    expect(cosmosFrame(28.5).oceans).toBe(1);
    expect(heightAt(28.5)).toBeGreaterThan(0.5);
  });

  it("keeps every value in range and never jumps between frames", () => {
    const unit = ["spark", "heat", "fog", "gather", "stars", "web", "galaxy", "galaxyLight", "sky", "nursery", "collapse", "proto", "jets", "sun", "disk", "swarm", "giants", "rocky", "clear", "theia", "ring", "moon", "crust", "clouds", "oceans", "settle"] as const;
    for (const { f } of frames) for (const k of unit) expect(f[k] >= 0 && f[k] <= 1, k).toBe(true);
    for (let i = 1; i < frames.length; i++) {
      for (const k of unit) expect(Math.abs(frames[i].f[k] - frames[i - 1].f[k]), `${k} at ${frames[i].t}`).toBeLessThan(0.2);
      expect(Math.abs(frames[i].f.exposure - frames[i - 1].f.exposure)).toBeLessThan(0.02);
    }
  });

  it("always has the next thing in sight before the last has gone, and ends on the flat sea", () => {
    for (const { t, f } of frames) {
      if (t < 0.6) continue;
      const seen = Math.max(f.spark, f.fog, f.gather * f.web, f.galaxyLight, f.nursery, t > 20 ? f.rocky : 0);
      expect(seen, `something at ${t.toFixed(2)}`).toBeGreaterThan(0.35);
    }
    // The galaxy is alight while the web is still all round it; the cloud is there before the galaxy's light goes.
    expect(cosmosFrame(9.4).galaxyLight * cosmosFrame(9.4).web).toBeGreaterThan(0.95);
    expect(cosmosFrame(14.2).galaxyLight * cosmosFrame(14.2).nursery).toBeGreaterThan(0.95);
    expect(cosmosFrame(COSMOS_SECONDS).settle).toBe(1);
    // The film it hands over to starts on that same sea, under the veil.
    expect(genesisFrame(0).veil).toBe(1);
    expect(COSMOS_OCEAN).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("is one shot: the camera is always closing in, never stops, and never jolts", () => {
    const step = 1 / 60;
    let last: { v: number; turn: V3 } | null = null;
    let fastest = 0;
    for (let t = 0.5; t <= COSMOS_SECONDS - 2 * step; t += step) {
      const [a, b] = [cosmosCamera(t), cosmosCamera(t + step)];
      const v = (Math.log(a.height) - Math.log(b.height)) / step;
      expect(v, `closing in at ${t.toFixed(2)}`).toBeGreaterThan(0);
      fastest = Math.max(fastest, v);
      const turn = sub(b.forward, a.forward);
      // Always turning a little, so nothing is ever a still picture; never whipping round.
      expect(length(turn) / step, `turning at ${t.toFixed(2)}`).toBeLessThan(0.35);
      if (last) {
        expect(Math.abs(v - last.v) / step, `no jolt at ${t.toFixed(2)}`).toBeLessThan(1.6);
        expect(length(sub(turn, last.turn)) / step / step, `no snatch at ${t.toFixed(2)}`).toBeLessThan(0.6);
      }
      last = { v, turn };
    }
    // The old film peaked at 3.4: a scene went by in a third of a second.
    expect(fastest).toBeLessThan(2.2);
  });

  it("flies through one space: every scale says the camera is in the same place", () => {
    for (let t = 0; t <= COSMOS_SECONDS; t += 0.25) {
      const c = cosmosCamera(t);
      const fromEarth: V3 = [0, 1, 2].map((i) => EARTH_PLACE[i] + c.earth[i] * EARTH_IN_SYSTEM) as V3;
      expect(length(sub(fromEarth, c.system)) / Math.max(1, length(c.system)), `system at ${t}`).toBeLessThan(1e-6);
      const fromSun: V3 = [0, 1, 2].map((i) => SUN_PLACE[i] + c.system[i] * SYSTEM_IN_GALAXY) as V3;
      // By the time either end can be told apart, they agree.
      if (t > 13.4) expect(length(sub(fromSun, c.galaxy)), `galaxy at ${t}`).toBeLessThan(1e-6);
      expect(length(sub([0, 1, 2].map((i) => c.galaxy[i] * GALAXY_IN_WEB) as V3, c.web))).toBeLessThan(1e-9);
      expect(length(c.forward)).toBeCloseTo(1, 6);
      expect(dot(c.right, c.forward)).toBeCloseTo(0, 6);
      expect(dot(c.up, c.forward)).toBeCloseTo(0, 6);
    }
  });

  it("keeps the Moon in the frame while it forms, on a phone held upright too", () => {
    for (const [w, h] of [[1440, 900], [390, 844], [360, 740]]) {
      const lens = lensFor(w, h);
      for (let t = 25.2; t <= 26.8; t += 0.1) {
        const c = cosmosCamera(t);
        const m = sub(moonAt(t, cosmosFrame(t).moonOrbit), c.earth);
        const z = dot(m, c.forward);
        expect(z).toBeGreaterThan(0);
        expect(Math.abs(dot(m, c.right)) / z / lens, `${w}x${h} at ${t.toFixed(1)}`).toBeLessThan(w > h ? w / h : 1);
        expect(Math.abs(dot(m, c.up)) / z / lens).toBeLessThan(w > h ? 1 : h / w);
      }
    }
  });

  it("draws smaller when frames run long, and only then", () => {
    expect(easedScale(1, 16.7)).toBe(1);
    expect(easedScale(1, 20)).toBe(1);
    expect(easedScale(1, 30)).toBeLessThan(0.8);
    let s = 1;
    for (let i = 0; i < 20; i++) s = easedScale(s, 50);
    expect(s).toBeCloseTo(0.45, 5);
    const big = filmSize(3840, 2160, 2);
    expect(big.width * big.height).toBeLessThan(1_800_000);
  });

  it("feeds the shaders every value they declare", () => {
    const frame = cosmosFrame(1);
    for (const [u, key] of Object.entries(COSMOS_UNIFORMS)) {
      expect(GLSL, u).toMatch(new RegExp(`\\b${u}\\b`));
      expect(key in frame, key).toBe(true);
    }
    // The rest are set by name in the renderer.
    const renderer = readFileSync("src/three/genesis/renderer.ts", "utf8");
    const declared = new Set([...GLSL.matchAll(/uniform (?:\w+ )?(?:float|vec[234]) ([^;]+);/g)].flatMap((m) => m[1].split(",").map((x) => x.trim().replace(/\[.*/, ""))));
    expect(declared.size).toBeGreaterThan(40);
    for (const u of declared) expect(COSMOS_UNIFORMS[u] !== undefined || new RegExp(`\\b${u}:`).test(renderer), u).toBe(true);
  });

  it("can be held for stills or left out", () => {
    expect(cosmosFlags("?cosmosAt=9")).toEqual({ off: false, hold: 9 });
    expect(cosmosFlags("?cosmosAt=99").hold).toBe(COSMOS_SECONDS);
    expect(cosmosFlags("?cosmos=off").off).toBe(true);
    expect(cosmosFlags("?genesisAt=12").off).toBe(true);
    expect(cosmosFlags("").off).toBe(false);
  });
});
