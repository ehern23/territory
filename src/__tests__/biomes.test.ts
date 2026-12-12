import { describe, expect, it } from "vitest";
import { BIOMES, BIOME_ORDER, speciesIndex } from "@/three/biomes/biomes";
import { seededRng } from "@/lib/random";
import { WEATHER, autoWeather, emptyWeather, forecastBlock } from "@/three/sky/weather";
import { celestial, clockFromDate, dstOffsetHours, moonIllumination } from "@/three/sky/celestial";

describe("biomes", () => {
  it("every biome picks valid species everywhere", () => {
    for (const id of BIOME_ORDER) {
      const b = BIOMES[id];
      const sp = speciesIndex(b);
      const rng = seededRng("biome-test", id);
      for (let i = 0; i < 400; i++) {
        const x = rng.range(-1500, 1500);
        const z = rng.range(-1500, 1500);
        const idx = b.pick({ rng, x, z, y: rng.range(-10, 600), mf: rng.next(), open: rng.next() }, sp);
        expect(idx).toBeGreaterThanOrEqual(0);
        expect(idx).toBeLessThan(b.species.length);
      }
    }
  });

  it("available biomes grow real trees", () => {
    for (const id of BIOME_ORDER.filter((b) => BIOMES[b].available)) {
      for (const s of BIOMES[id].species) {
        const shape = s.shape();
        expect(shape.cards.length).toBeGreaterThan(50);
        expect(shape.height).toBeGreaterThan(5);
      }
    }
  });
});

describe("sky", () => {
  it("puts the sun up at noon and down at midnight, rising in the east", () => {
    const d = new Date(2026, 5, 21, 12, 0, 0);
    const noon = celestial(clockFromDate(d, 12 + (d.getTimezoneOffset() !== new Date(2026, 0, 1).getTimezoneOffset() ? 1 : 0)));
    // The valley keeps a perpetual equinox (celestial.SEASON_DAY): at 38°N the
    // noon sun stands 52° up whatever the calendar says.
    expect(noon.sun.y).toBeGreaterThan(0.75);
    expect(noon.sun.y).toBeLessThan(0.82);
    const midnight = celestial(clockFromDate(d, 0));
    expect(midnight.sun.y).toBeLessThan(0);
    const morning = celestial(clockFromDate(d, 7));
    expect(morning.sun.x).toBeGreaterThan(0);
    const evening = celestial(clockFromDate(d, 19));
    expect(evening.sun.x).toBeLessThan(0);
  });

  it("keeps the evening gold in every season", () => {
    const DEG = Math.PI / 180;
    for (const month of [0, 3, 5, 8, 10]) {
      const d = new Date(2026, month, 15, 12, 0, 0);
      const dst = d.getTimezoneOffset() !== new Date(2026, 0, 1).getTimezoneOffset() ? 1 : 0;
      // 5:30 pm solar time: the sun is low but still up.
      const el = celestial(clockFromDate(d, 17.5 + dst)).sunElevation / DEG;
      expect(el).toBeGreaterThan(2);
      expect(el).toBeLessThan(10);
    }
  });

  describe("the moon", () => {
    const DEG = Math.PI / 180;
    const d = new Date(2026, 11, 11, 12, 0, 0);
    const dst = dstOffsetHours(d);
    const at = (solar: number) => celestial(clockFromDate(d, solar + dst));

    it("comes up in the east as the sun goes down in the west, and lasts the night", () => {
      const sunset = at(18.1);
      expect(sunset.sunElevation / DEG).toBeLessThan(0);
      expect(sunset.sun.x).toBeLessThan(-0.9);
      const rising = at(19);
      expect(rising.moonElevation / DEG).toBeGreaterThan(2);
      expect(rising.moon.x).toBeGreaterThan(0.9);
      // Up all night, highest near midnight.
      for (let h = 19; h <= 29.5; h += 0.5) expect(at(h % 24).moonElevation, `${h % 24}h`).toBeGreaterThan(0);
      const heights = Array.from({ length: 24 }, (_, h) => at(h).moonElevation);
      expect([23, 0, 1]).toContain(heights.indexOf(Math.max(...heights)));
      // …and in the west by morning.
      expect(at(6).moon.x).toBeLessThan(-0.8);
      expect(at(12).moonElevation).toBeLessThan(0);
    });

    it("keeps to the far side of the sky from the sun, whatever the date", () => {
      for (const day of [new Date(2026, 8, 26), new Date(2026, 11, 11), new Date(2027, 2, 3)])
        for (let h = 0; h < 24; h++) {
          const c = celestial(clockFromDate(day, h));
          expect(c.sun.angleTo(c.moon) / DEG).toBeGreaterThan(160);
          expect(c.moonIllumination).toBeGreaterThan(0.97);
        }
    });

    it("rides with the sun when new and follows it by a quarter turn at first quarter", () => {
      const sky = (moonAge: number) => celestial({ dayOfYear: 265, solarHours: 15, moonAge });
      const apart = (moonAge: number) => sky(moonAge).sun.angleTo(sky(moonAge).moon) / DEG;
      expect(apart(0)).toBeLessThan(6);
      expect(apart(29.530588853 / 4)).toBeGreaterThan(84);
      expect(apart(29.530588853 / 4)).toBeLessThan(96);
    });
  });

  it("moon phase runs from new to full", () => {
    expect(moonIllumination(0)).toBeCloseTo(0, 5);
    expect(moonIllumination(29.530588853 / 2)).toBeCloseTo(1, 5);
  });

  it("forecast is deterministic and eases between blocks", () => {
    expect(forecastBlock(1234)).toBe(forecastBlock(1234));
    const out = emptyWeather();
    const a = autoWeather(1000.1, out).params.cover;
    const b = autoWeather(1000.1, emptyWeather()).params.cover;
    expect(a).toBe(b);
    for (const w of Object.values(WEATHER)) expect(w.cover).toBeGreaterThanOrEqual(0);
  });
});
