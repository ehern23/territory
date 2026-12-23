import type { SkyState } from "../sky/skyState";

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface AirLight {
  /** How much the clear air under the trees catches the sun, 0 to about 1.7. */
  beam: number;
  /** Density of the mist lying on the ground, per metre. */
  pool: number;
  /** Brightness of the light in it. */
  power: number;
}

/**
 * How much of the light can be seen on its way through the forest.
 *
 * Beams need a low sun, so there is something for it to come between, and a
 * clear sky, so there is one direction for it to come from. Mist needs a
 * cold night: it lies thickest at first light and burns off by mid-morning,
 * a little of it comes back at sunset, and rain brings a little at any hour, never so much that it hides the trees.
 *
 * `air` is the biome's own: a redwood grove lives on fog, a tide flat is open.
 */
export function airLight(sky: Pick<SkyState, "sunElevationDeg" | "sunDir" | "night" | "golden" | "weather" | "lightIntensity">, air = 1, out: AirLight = { beam: 0, pool: 0, power: 0 }): AirLight {
  const el = sky.sunElevationDeg;
  const w = sky.weather;
  const low = 1 - smooth(12, 45, el);
  const day = smooth(-1, 4, el);
  const clear = 1 - 0.9 * Math.min(1, Math.max(w.dim, w.heavy));
  const dawn = sky.sunDir.x > 0 ? smooth(-6, 2, el) * (1 - smooth(14, 32, el)) : 0;
  out.beam = air * clear * ((0.4 + 1.2 * low) * day + 0.35 * sky.night);
  out.pool = air * (0.0009 + 0.0068 * dawn + 0.0022 * sky.golden + 0.0016 * sky.night + 0.0008 * w.rain + 0.0035 * w.haze * (1 - 0.55 * w.rain));
  out.power = sky.lightIntensity * 0.42;
  return out;
}
