/**
 * The prologue to the genesis: from the beginning of the universe to the
 * young Earth, as a wordless time-lapse of about half a minute, played on a
 * first visit before the territory builds itself (timeline.ts). Like the
 * film it is a pure function of one clock; `Cosmos` (components) shows it,
 * `renderer.ts` draws it with the passes in cosmosShader.ts, and the forest
 * loads behind it.
 *
 * It is one shot in one space, not a run of pictures. The Earth sits in the
 * solar system, the solar system on an arm of the galaxy, and the galaxy at a
 * knot of the cosmic web, each at its own scale (EARTH_IN_SYSTEM and so on),
 * and a single camera (cosmosCamera) flies the whole way in. What it is flying
 * toward is always already there, a speck that grows; what it leaves behind
 * passes the lens. So nothing dissolves into anything: the plasma thins into the web's
 * threads, gas falls together into the galaxy, a cloud on its arm collapses
 * into the Sun's disk, and the disk's third planet is the Earth.
 *
 * What it shows, and when (years ago; checked with Exa against the sources
 * in the README): see COSMOS_CHAPTERS.
 */

export const COSMOS_SECONDS = 32;

/** The sea the prologue ends on and the film's plates arrive over (sRGB). Also the genesis veil's colour on a first visit. */
export const COSMOS_OCEAN = "#0c2433";

/** Shown before the first frame, while the page loads: the void. */
export const COSMOS_VOID = "#020305";

export interface CosmosChapter {
  id: string;
  at: number;
  /** What it stands for, for tests and the README. */
  what: string;
  /** Years before present, as published estimates give them. */
  yearsAgo: number;
}

/** When Theia strikes, seconds into the prologue. */
export const THEIA_HITS = 23.8;
/** When it starts to be drawn: still out of the picture, on its way. */
export const THEIA_COMES = 21.8;
/** When the light bursts out of the point. */
export const BANG_AT = 1.3;
/** When the Sun ignites. */
export const SUN_AT = 18;

export const COSMOS_CHAPTERS: CosmosChapter[] = [
  // A picture: the Big Bang was space itself expanding everywhere, not an explosion from a place, but a point is how it can be seen.
  { id: "point", at: 0, what: "The void and a single point", yearsAgo: 13.8e9 },
  { id: "bang", at: BANG_AT, what: "The Big Bang: a hot, dense, nearly uniform plasma, expanding and cooling", yearsAgo: 13.8e9 },
  { id: "light", at: 3.6, what: "Atoms form and the glowing fog clears (recombination); the afterglow fades", yearsAgo: 13.8e9 - 380_000 },
  { id: "web", at: 4.0, what: "Dark ages: gas and dark matter gather along the cosmic web", yearsAgo: 13.7e9 },
  { id: "stars", at: 5.2, what: "The first stars, hot and blue-white (thought to be 100–200 million years in)", yearsAgo: 13.65e9 },
  { id: "galaxies", at: 6.2, what: "Small galaxies at the web's knots (bright ones by 280 million years, seen by Webb)", yearsAgo: 13.5e9 },
  { id: "milkyway", at: 8.0, what: "Gas and stars fall together into the Milky Way, whose disk began forming about 13 billion years ago and settled into a spiral", yearsAgo: 13.0e9 },
  { id: "nursery", at: 13.2, what: "A dusty cloud on a spiral arm, lit by young stars", yearsAgo: 4.57e9 },
  { id: "cloud", at: 15.0, what: "Its core collapses and spins up: a protostar with jets, and a disk", yearsAgo: 4.57e9 },
  { id: "sun", at: SUN_AT, what: "The Sun ignites and clears the gas; planetesimals; the giant planets form first, the rocky ones after", yearsAgo: 4.567e9 },
  { id: "planets", at: 20.6, what: "Down onto the third planet: the young Earth, molten", yearsAgo: 4.54e9 },
  { id: "theia", at: 22.4, what: "Theia, a Mars-sized body from nearer the Sun, strikes the Earth; the Moon forms close in; the Earth is left tipped over and spinning fast", yearsAgo: 4.5e9 },
  { id: "crust", at: 25.0, what: "The magma ocean cools into a dark crust", yearsAgo: 4.45e9 },
  { id: "oceans", at: 26.2, what: "Steam rains out into oceans", yearsAgo: 4.4e9 },
  { id: "descent", at: 27.6, what: "Down through the clouds to the sea", yearsAgo: 4.0e9 },
];

/** Earth's axial tilt today, degrees. */
export const EARTH_TILT_DEG = 23.4;
/** How far over the impact leaves it, degrees, before the tilt settles toward today's (the real early value is not known; models give large ones). */
export const KNOCKED_TILT_DEG = 40;
/** The Moon's radius against the Earth's. */
export const MOON_SIZE = 0.273;
/** Theia's radius against the Earth's: about Mars. */
export const THEIA_SIZE = 0.53;
/** The Roche limit for the Moon, in Earth radii: the debris ring lies inside it and the Moon gathers just outside. */
export const ROCHE_LIMIT = 2.9;

// ---- The nested world. Real ratios are astronomically larger; these keep each thing a speck in the last and no more.
/** The Earth's radius, in units of its distance from the Sun. */
export const EARTH_IN_SYSTEM = 0.012;
/** One solar-system unit, in units of the galaxy's radius. */
export const SYSTEM_IN_GALAXY = 0.004;
/** The galaxy's radius, in units of the web's. */
export const GALAXY_IN_WEB = 0.03;

export type V3 = [number, number, number];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

/** How tightly the galaxy's arms wind, and where on one the Sun is: about three fifths of the way out. */
export const ARM_WIND = 3.2;
const SUN_R = 0.6;
const SUN_ANGLE = Math.log(SUN_R) * ARM_WIND;
/** The galaxy's plane, leaning against the solar system's (as ours does, by about 60 degrees). Columns: its x, pole and z. */
export const GALAXY_BASIS: [V3, V3, V3] = (() => {
  const pole = unit([0.35, 0.8, -0.5]);
  const x = unit(cross(pole, [0, 0, 1]));
  return [x, pole, cross(x, pole)];
})();
const inGalaxy = (x: number, y: number, z: number): V3 =>
  add(add(scale(GALAXY_BASIS[0], x), GALAXY_BASIS[1], y), GALAXY_BASIS[2], z);
export const SUN_PLACE: V3 = inGalaxy(SUN_R * Math.cos(SUN_ANGLE), 0, SUN_R * Math.sin(SUN_ANGLE));

/** Where the Earth is round the Sun. The sunlight falls on it from the opposite way. */
const EARTH_ANGLE = -1.95;
export const EARTH_PLACE: V3 = [Math.cos(EARTH_ANGLE), 0, Math.sin(EARTH_ANGLE)];

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const smoother = (x: number) => {
  const t = clamp01(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/**
 * A smooth line through the keys: natural cubic spline, so speed and
 * acceleration are both continuous and no key can be felt as the camera
 * passes it. It starts and ends with the given slopes.
 */
function spline(keys: [number, number][], startSlope = 0, endSlope = 0): (t: number) => number {
  const n = keys.length;
  const h = keys.slice(1).map((k, i) => k[0] - keys[i][0]);
  const s = h.map((d, i) => (keys[i + 1][1] - keys[i][1]) / d);
  // Slopes at the keys, from a tridiagonal system.
  const m = new Array<number>(n).fill(0);
  const c = new Array<number>(n).fill(0);
  m[0] = startSlope;
  for (let i = 1; i < n - 1; i++) {
    const a = h[i];
    const b = 2 * (h[i - 1] + h[i]);
    const d = 3 * (h[i] * s[i - 1] + h[i - 1] * s[i]);
    const w = b - a * c[i - 1];
    c[i] = h[i - 1] / w;
    m[i] = (d - a * m[i - 1]) / w;
  }
  m[n - 1] = endSlope;
  for (let i = n - 2; i > 0; i--) m[i] -= c[i] * m[i + 1];
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1] + startSlope * (t - keys[0][0]);
    if (t >= keys[n - 1][0]) return keys[n - 1][1] + endSlope * (t - keys[n - 1][0]);
    let i = 0;
    while (t > keys[i + 1][0]) i++;
    const u = (t - keys[i][0]) / h[i];
    const u2 = u * u;
    const u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * keys[i][1] + (u3 - 2 * u2 + u) * h[i] * m[i] + (3 * u2 - 2 * u3) * keys[i + 1][1] + (u3 - u2) * h[i] * m[i + 1];
  };
}

/**
 * How far the camera is from what it is flying to: the natural log of its
 * height over the Earth, in Earth radii. One line for the whole flight, from
 * 2 million radii out (across the web) to just over the waves.
 */
const HEIGHT = spline(
  [
    [0, 14.75], [4, 14.55], [7.5, 13.5], [10.6, 11.25], [12.4, 9.6], [14.6, 6.95], [16.8, 5.75], [19, 4.95],
    [21.6, 2.35], [23.4, 1.72], [25.4, 1.62], [27.2, 1.2], [29, -0.9], [30.6, -4.0], [32, -6.4],
  ],
  0,
  -1.2,
);
/** Round it: azimuth and angle down from the pole, in radians. Always drifting, so there is always depth to see. */
const AZIMUTH = spline([[0, -0.5], [6, -0.28], [11, 0.35], [15, 0.85], [19, 1.42], [22, 1.95], [25, 2.25], [28, 2.42], [32, 2.5]], 0.02, 0.01);
const POLAR = spline([[0, 1.3], [6, 1.22], [11, 0.98], [15, 1.1], [17, 1.17], [18.8, 1.33], [20.4, 1.28], [22, 1.3], [25, 1.28], [28, 1.2], [32, 1.15]], 0, 0);
/** Raised from straight at it toward the horizon, radians, on the way down to the sea. */
const LIFT = (t: number) => 0.54 * smoother(ramp(t, 26, 30.2)) - 0.42 * smoother(ramp(t, 28.6, 32));
/** A slow lean of the horizon. */
const ROLL = spline([[0, -0.2], [8, -0.06], [13, 0.16], [18, -0.12], [23, 0.1], [28, 0.12], [32, 0]], 0, 0);

export interface CosmosCamera {
  right: V3;
  up: V3;
  forward: V3;
  /** Where it is, in each thing's own units from that thing's centre. */
  web: V3;
  galaxy: V3;
  system: V3;
  earth: V3;
  /** Its distance from what it is looking at, in each thing's own units. */
  webFar: number;
  galaxyFar: number;
  systemFar: number;
  /** Height over the Earth, in Earth radii. */
  height: number;
}

export function heightAt(t: number): number {
  return Math.exp(HEIGHT(t));
}

export function cosmosCamera(t: number): CosmosCamera {
  const height = heightAt(t);
  const az = AZIMUTH(t);
  const polar = POLAR(t);
  const from: V3 = [Math.sin(polar) * Math.cos(az), Math.cos(polar), Math.sin(polar) * Math.sin(az)];
  const far = 1 + height;
  // It circles the Sun first, and moves its attention to the Earth as it closes in.
  const toEarth = smoother(ramp(t, 17.6, 21.8));
  const lookSystem = scale(EARTH_PLACE, toEarth);
  const system = add(lookSystem, from, far * EARTH_IN_SYSTEM);
  const earth = add(scale(add(lookSystem, EARTH_PLACE, -1), 1 / EARTH_IN_SYSTEM), from, far);
  // The same, one scale out: the galaxy's centre first, then the Sun's place on its arm.
  const galaxyFar = far * EARTH_IN_SYSTEM * SYSTEM_IN_GALAXY;
  const toSun = smoother(ramp(t, 9.2, 13.4));
  const galaxy = add(add(scale(SUN_PLACE, toSun), scale(lookSystem, SYSTEM_IN_GALAXY)), from, galaxyFar);
  const web = scale(galaxy, GALAXY_IN_WEB);

  const back = unit(from);
  let right = unit(cross([0, 1, 0], back));
  let up = cross(back, right);
  const lift = LIFT(t);
  const forward = unit(add(scale(back, -Math.cos(lift)), up, Math.sin(lift)));
  up = cross(right, forward);
  const roll = ROLL(t);
  [right, up] = [add(scale(right, Math.cos(roll)), up, Math.sin(roll)), add(scale(up, Math.cos(roll)), right, -Math.sin(roll))];
  return { right, up, forward, web, galaxy, system, earth, webFar: galaxyFar * GALAXY_IN_WEB, galaxyFar, systemFar: far * EARTH_IN_SYSTEM, height };
}

/** One frame of the prologue: every value the shaders need, 0-1 unless said. */
export interface CosmosFrame {
  /** The single point. */
  spark: number;
  /** How far the light has spread from it, in the web's units: past the camera in a moment, then everywhere. */
  ball: number;
  /** The size of space, 1 as the web forms: everything in it draws apart as this grows. */
  expand: number;
  /** How hot the young universe still is, 1 white … 0 a dull red. */
  heat: number;
  /** How opaque the glowing gas is, before light runs free. */
  fog: number;
  /** Gas and matter drawn from an even haze into the web's threads. */
  gather: number;
  /** The first stars along it. */
  stars: number;
  /** The web and everything in it, thinning out as the camera goes into one knot of it. */
  web: number;
  /** Gas and stars falling together: 0 a ragged cloud … 1 the spiral. */
  galaxy: number;
  /** The galaxy's light. */
  galaxyLight: number;
  galaxySpin: number;
  /** The sky seen from inside the galaxy: its stars and the band of its plane. */
  sky: number;
  /** The cloud on the arm. */
  nursery: number;
  collapse: number;
  /** The cloud's core, glowing as it is squeezed. */
  proto: number;
  jets: number;
  sun: number;
  /** How far the new Sun has blown the gas clear, in system units. */
  wind: number;
  disk: number;
  /** Planetesimals, thick in the disk before the planets sweep them up. */
  swarm: number;
  giants: number;
  rocky: number;
  /** The disk clearing. */
  clear: number;
  /** 0 Theia far off … 1 touching. */
  theia: number;
  /** Seconds since the impact (0 before it). */
  impact: number;
  /** Debris round the Earth. */
  ring: number;
  moon: number;
  /** The Moon's distance, in Earth radii: born just outside the Roche limit, then drawing away. */
  moonOrbit: number;
  /** 0 molten … 1 crusted over. */
  crust: number;
  clouds: number;
  oceans: number;
  /** How far the Earth has turned, radians: slowly at first, fast after the impact (a day of about five hours), slowing as the Moon draws away, still for the fall to the sea. */
  spin: number;
  /** The Earth's axial tilt, radians: knocked over by the impact, then settling to today's 23.4 degrees. */
  tilt: number;
  /** The eye (or the lens) opening up for the dark and closing down for the light. */
  exposure: number;
  /** The last of the prologue becoming the sea the film starts on. */
  settle: number;
}

/** Turning rate, radians a second of film. */
function spinRate(t: number) {
  const fall = smooth(ramp(t, 26.4, 28.6));
  const knock = smooth(ramp(t, THEIA_HITS, THEIA_HITS + 0.5));
  const tides = 0.85 - 0.45 * smooth(ramp(t, 25, 27.4));
  return (0.16 + (tides - 0.16) * knock) * (1 - fall);
}

/** The sum of the turning rate, so the Earth is at the same place at any frame rate. */
const SPIN_STEP = 0.02;
const SPIN = (() => {
  const out = [0];
  for (let i = 1; i <= Math.ceil(COSMOS_SECONDS / SPIN_STEP) + 1; i++) out.push(out[i - 1] + spinRate((i - 0.5) * SPIN_STEP) * SPIN_STEP);
  return out;
})();
function spinAt(t: number) {
  const x = Math.min(Math.max(t, 0), COSMOS_SECONDS) / SPIN_STEP;
  const i = Math.floor(x);
  return SPIN[i] + (SPIN[i + 1] - SPIN[i]) * (x - i);
}

const EXPOSURE = spline([[0, 1.1], [1.6, 0.8], [3.4, 0.9], [5, 1.35], [9, 1.15], [13, 1.2], [16.5, 1.15], [18.4, 0.8], [21.5, 1.0], [27, 1.0], [32, 1]], 0, 0);
const DEG = Math.PI / 180;

export function cosmosFrame(t: number): CosmosFrame {
  const since = Math.max(0, t - BANG_AT);
  const tilt = KNOCKED_TILT_DEG * DEG * smooth(ramp(t, THEIA_HITS, THEIA_HITS + 1.4));
  return {
    spark: smooth(ramp(t, 0.15, 1.1)) * (1 - smooth(ramp(t, BANG_AT + 0.3, BANG_AT + 0.9))),
    ball: since <= 0 ? 0 : 0.02 + 3.4 * Math.pow(since, 1.7) + 26 * smooth(ramp(t, BANG_AT + 0.6, BANG_AT + 2)),
    // Fast at first and ever slower, never quite still.
    expand: 0.2 + 0.8 * (1 - Math.exp(-since * 0.55)) + 0.012 * since,
    heat: Math.pow(1 - ramp(t, BANG_AT + 0.1, 5.4), 1.25),
    fog: smooth(ramp(t, BANG_AT - 0.05, BANG_AT + 0.25)) * (1 - smooth(ramp(t, 2.8, 5.2))),
    gather: smooth(ramp(t, 2.2, 7.2)),
    stars: smooth(ramp(t, 5.0, 7.6)),
    web: smooth(ramp(t, BANG_AT, BANG_AT + 0.4)) * (1 - smooth(ramp(t, 9.4, 12.2))),
    galaxy: smooth(ramp(t, 7.4, 12.0)),
    galaxyLight: smooth(ramp(t, 6.2, 8.8)) * (1 - smooth(ramp(t, 14.2, 16.2))),
    galaxySpin: 0.16 * (13 - t) * (1 - smooth(ramp(t, 10, 13.4))),
    sky: smooth(ramp(t, 12.6, 16.6)),
    nursery: smooth(ramp(t, 11.6, 13.6)) * (1 - smooth(ramp(t, 20.0, 21.6))),
    collapse: smooth(ramp(t, 14.4, 18.4)),
    proto: smooth(ramp(t, 15.0, 17.6)),
    jets: smooth(ramp(t, 16.4, 17.4)) * (1 - smooth(ramp(t, 18.2, 19.6))),
    sun: smooth(ramp(t, SUN_AT - 0.5, SUN_AT + 0.9)),
    wind: 0.05 + 5 * smooth(ramp(t, SUN_AT, SUN_AT + 2.6)),
    disk: smooth(ramp(t, 15.6, 17.8)),
    swarm: smooth(ramp(t, 17.4, 18.6)) * (1 - smooth(ramp(t, 20.6, 22.2))),
    giants: smooth(ramp(t, 16.7, 17.8)),
    rocky: smooth(ramp(t, 18.6, 20.2)),
    clear: smooth(ramp(t, 18.3, 21.0)),
    theia: ramp(t, THEIA_COMES, THEIA_HITS),
    impact: Math.max(0, t - THEIA_HITS),
    ring: smooth(ramp(t, THEIA_HITS + 0.02, THEIA_HITS + 0.3)) * (1 - smooth(ramp(t, 26.4, 28.2))),
    moon: smooth(ramp(t, 25.0, 26.8)),
    moonOrbit: ROCHE_LIMIT + 0.15 + 0.6 * smooth(ramp(t, 25.6, 30)),
    crust: smooth(ramp(t, 24.8, 26.8)),
    clouds: smooth(ramp(t, 25.6, 27.6)),
    oceans: smooth(ramp(t, 26.0, 27.9)),
    spin: spinAt(t),
    tilt: tilt + (EARTH_TILT_DEG * DEG - KNOCKED_TILT_DEG * DEG) * smooth(ramp(t, 25.4, 28)),
    exposure: EXPOSURE(t),
    settle: smooth(ramp(t, 30.75, 31.55)),
  };
}

/** The shaders' name for each value of the frame. */
export const COSMOS_UNIFORMS: Record<string, keyof CosmosFrame> = {
  uSpark: "spark",
  uBall: "ball",
  uExpand: "expand",
  uHeat: "heat",
  uFog: "fog",
  uGather: "gather",
  uStars: "stars",
  uWeb: "web",
  uGalaxy: "galaxy",
  uGalaxyLight: "galaxyLight",
  uGalaxySpin: "galaxySpin",
  uSky: "sky",
  uNursery: "nursery",
  uCollapse: "collapse",
  uProto: "proto",
  uJets: "jets",
  uSun: "sun",
  uWind: "wind",
  uDisk: "disk",
  uSwarm: "swarm",
  uGiants: "giants",
  uRocky: "rocky",
  uClear: "clear",
  uTheia: "theia",
  uImpact: "impact",
  uRing: "ring",
  uMoon: "moon",
  uMoonOrbit: "moonOrbit",
  uCrust: "crust",
  uClouds: "clouds",
  uOceans: "oceans",
  uSpin: "spin",
  uTilt: "tilt",
  uExposure: "exposure",
  uSettle: "settle",
};

/** QA: `?cosmosAt=9` holds the prologue at that second; `?cosmos=off` leaves it out. */
export function cosmosFlags(search: string): { off: boolean; hold: number | null } {
  const q = new URLSearchParams(search);
  const at = q.get("cosmosAt");
  const hold = at !== null && at !== "" && Number.isFinite(Number(at)) ? Math.min(COSMOS_SECONDS, Math.max(0, Number(at))) : null;
  return { off: q.get("cosmos") === "off" || q.has("genesisAt"), hold };
}

