/**
 * The prologue to the genesis: from the beginning of the universe to the
 * young Earth, as a wordless time-lapse of about nineteen seconds, played on
 * a first visit before the territory builds itself (timeline.ts). Like the
 * film it is a pure function of one clock; `Cosmos` (components) draws it with
 * one fragment shader (cosmosShader.ts) while the forest loads behind it.
 *
 * It is one unbroken shot. A single zoom (zoomAt) runs the whole way, from the
 * scale of the universe down to the sea: it slows for each event and speeds
 * between them but never stops, and each picture hands over to the next
 * while it is still moving, centred on the thing the camera is flying into.
 *
 * What it shows, and when (years ago; checked with Exa against the sources
 * in the README):
 *
 *   0.0  the void, and a single point of light              13.8 billion
 *        (a picture: the Big Bang was space itself expanding everywhere,
 *        not an explosion from a place, but a point is how it can be seen)
 *   1.0  the Big Bang: the light is everywhere at once, a nearly uniform
 *        plasma, white hot, expanding and cooling through yellow and orange
 *   3.4  atoms form and the fog clears; its afterglow (the cosmic microwave
 *        background) reddens and fades out of sight    ~380,000 years after
 *   4.0  the dark ages: gas and dark matter gather along a web, unseen
 *   4.8  the first stars, hot and blue-white, a few dying as supernovae
 *                                                      ~100-200 million years after
 *   5.4  small, clumpy galaxies gather at the web's knots   ~300 million years after
 *   6.2  the camera dives into one, which grows and settles into a spiral:
 *        the Milky Way                                     disk from ~13 billion
 *   8.7  a dark, dusty cloud among young stars on one of its arms
 *   9.3  its core collapses; the protostar fires jets; a disk forms  4.57 billion
 *  10.6  the Sun ignites; the disk fills with planetesimals; the giant
 *        planets form first, the rocky ones after
 *  11.6  down onto the third planet, the Earth, glowing    ~4.54 billion
 *  13.4  Theia, about the size of Mars, comes in from the Sun's side and
 *        strikes it a glancing blow                        ~4.5 billion
 *  14.5  the debris rings the Earth inside the limit where tides tear a moon
 *        apart, and the Moon gathers just outside it, close and huge; the
 *        Earth is left spinning fast and tipped over; the Moon starts to
 *        draw away, the day lengthens, and the tilt settles toward today's
 *  15.6  the magma ocean crusts over, dark, still struck now and then
 *  16.0  steam rains out, and oceans spread                ~4.4 billion
 *  17.3  down through the clouds to the open sea, where the film goes on
 */

export const COSMOS_SECONDS = 19.4;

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

export const COSMOS_CHAPTERS: CosmosChapter[] = [
  { id: "point", at: 0, what: "The void and a single point", yearsAgo: 13.8e9 },
  { id: "bang", at: 1.0, what: "The Big Bang: a hot, dense, nearly uniform plasma, expanding and cooling", yearsAgo: 13.8e9 },
  { id: "light", at: 3.4, what: "Atoms form and the glowing fog clears (recombination); the afterglow fades", yearsAgo: 13.8e9 - 380_000 },
  { id: "web", at: 4.0, what: "Dark ages: gas and dark matter gather along the cosmic web", yearsAgo: 13.7e9 },
  { id: "stars", at: 4.8, what: "The first stars, hot and blue-white (thought to be 100–200 million years in); supernovae", yearsAgo: 13.65e9 },
  { id: "galaxies", at: 5.4, what: "Small, clumpy galaxies at the web's knots (bright ones by 280 million years, seen by Webb)", yearsAgo: 13.5e9 },
  { id: "milkyway", at: 6.2, what: "Into the Milky Way, whose disk began forming about 13 billion years ago and settled into a spiral", yearsAgo: 13.0e9 },
  { id: "nursery", at: 8.7, what: "A dark, dusty cloud among young stars on a spiral arm", yearsAgo: 4.57e9 },
  { id: "cloud", at: 9.3, what: "Its core collapses: a protostar with jets, and a disk", yearsAgo: 4.57e9 },
  { id: "sun", at: 10.6, what: "The Sun ignites; planetesimals; the giant planets form first, the rocky ones after", yearsAgo: 4.567e9 },
  { id: "planets", at: 11.6, what: "Down onto the third planet: the young Earth", yearsAgo: 4.54e9 },
  { id: "theia", at: 13.4, what: "Theia, a Mars-sized body from nearer the Sun, strikes the Earth; the Moon forms close in; the Earth is left tipped over and spinning fast", yearsAgo: 4.5e9 },
  { id: "crust", at: 15.6, what: "The magma ocean cools into a dark crust, still struck by impacts now and then", yearsAgo: 4.45e9 },
  { id: "oceans", at: 16.0, what: "Steam rains out into oceans", yearsAgo: 4.4e9 },
  { id: "descent", at: 17.3, what: "Down to the sea", yearsAgo: 4.0e9 },
];

/** When Theia strikes, seconds into the prologue. */
export const THEIA_HITS = 14.4;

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

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/**
 * The camera's speed of approach through the prologue, in natural-log units
 * of zoom a second, at these moments (linear between). It is never negative,
 * and changes speed without a jolt: slow while something happens, fast in
 * between, slowest of all while the Earth is made.
 */
const ZOOM_SPEED: [number, number][] = [
  [0, 0], [4.2, 0], [5.0, 0.12], [6.0, 0.6], [6.8, 2.2], [8.1, 3.2], [8.8, 1.6], [9.4, 0.32], [10.6, 0.2],
  [11.4, 0.5], [11.9, 1.4], [12.6, 1.5], [13.1, 0.6], [13.6, 0.015], [17.0, 0.015], [17.5, 1.0], [18.2, 3.4], [19.4, 3.0],
];

function zoomSpeed(t: number): number {
  const k = ZOOM_SPEED;
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (t <= k[i][0]) {
      const [t0, v0] = k[i - 1];
      const [t1, v1] = k[i];
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
  }
  return k[k.length - 1][1];
}

const ZOOM_STEP = 0.005;
const ZOOM_TABLE = (() => {
  const n = Math.ceil(COSMOS_SECONDS / ZOOM_STEP) + 2;
  const out = new Float64Array(n);
  for (let i = 1; i < n; i++) out[i] = out[i - 1] + ((zoomSpeed((i - 1) * ZOOM_STEP) + zoomSpeed(i * ZOOM_STEP)) / 2) * ZOOM_STEP;
  return out;
})();

/** How far the camera has come by second t: the natural log of its zoom since the start. */
export function zoomAt(t: number): number {
  const x = Math.min(Math.max(t, 0), COSMOS_SECONDS) / ZOOM_STEP;
  const i = Math.floor(x);
  const f = x - i;
  return ZOOM_TABLE[i] + (ZOOM_TABLE[Math.min(i + 1, ZOOM_TABLE.length - 1)] - ZOOM_TABLE[i]) * f;
}

/** The galaxies picture and the solar system picture each take the shared zoom from their own starting point. */
const GALAXY_FROM = 5.4;
const SYSTEM_FROM = 9.2;

/** One frame of the prologue: every value the shader needs, 0-1 unless said. */
export interface CosmosFrame {
  /** The single point. */
  spark: number;
  /** 0 the point … 1 the light fills everything. */
  bang: number;
  /** How hot the young universe still is, 1 white … 0 a dull red. */
  heat: number;
  /** The opaque glowing fog, before light runs free. */
  fog: number;
  /** The afterglow left behind it (the cosmic microwave background), fading out of sight as it cools. */
  afterglow: number;
  /** The cosmic web, seen faintly as the gas gathers. */
  web: number;
  /** The first stars along it. */
  stars: number;
  /** Small, clumpy galaxies at its knots. */
  galaxies: number;
  /** The Milky Way settling from a clumpy disk into a spiral. */
  spiral: number;
  /** Screen size of the galaxies picture, in units of the screen's short side (the shared zoom). */
  galaxySize: number;
  /** 0 looking at the galaxy's centre … 1 at the Sun's place on an arm. */
  galaxyAim: number;
  /** The universe and the galaxy: its weight on screen. */
  deep: number;
  /** The birth of the solar system: its weight on screen. */
  system: number;
  /** The dark cloud and the young stars round it, on the arm. */
  nursery: number;
  collapse: number;
  /** The protostar's two jets. */
  jets: number;
  sun: number;
  disk: number;
  /** Planetesimals, thick in the disk before the planets sweep them up. */
  swarm: number;
  /** Jupiter and Saturn, which form within a few million years. */
  giants: number;
  /** The rocky planets, which take tens of millions. */
  rocky: number;
  /** The disk clearing. */
  clear: number;
  /** The solar system and Earth pictures' zoom (the shared zoom): 1 as the cloud fills the screen, ~18 on the Earth (its radius 0.006 of it), ~5000 at the sea. */
  systemZoom: number;
  /** The Earth, close up: its weight on screen. */
  earth: number;
  /** 0 Theia far off … 1 touching. */
  theia: number;
  /** Seconds since the impact (0 before it). */
  impact: number;
  /** Debris ring round the Earth. */
  ring: number;
  moon: number;
  /** The Moon's distance, in Earth radii: born just outside the Roche limit, then drawing away. */
  moonOrbit: number;
  /** The axis, drawn while the tilt settles. */
  axis: number;
  /** 0 molten … 1 crusted over. */
  crust: number;
  /** Impacts still flashing on the young crust. */
  bombard: number;
  clouds: number;
  oceans: number;
  /** 0 the whole Earth … 1 at the sea's surface. */
  descent: number;
  /** Fading the last of the prologue into the plain sea the film starts on. */
  settle: number;
  /** How far the Earth has turned, radians: slowly at first, fast after the impact (a day of about five hours), slowing as the Moon draws away, still for the fall to the sea. */
  spin: number;
  /** The Earth's axial tilt on screen, radians: knocked over by the impact, then settling to today's 23.4 degrees. */
  tilt: number;
}

/** Turning rate, radians a second of film. */
function spinRate(t: number) {
  const fall = smooth(ramp(t, 17.2, 18.2));
  const tides = 2.4 - 1.1 * smooth(ramp(t, 15.4, 17.4));
  return (t < THEIA_HITS ? 0.35 : tides) * (1 - fall);
}

/** The Earth's turn by second t: the sum of its rate (stepped, so it is exact at any frame rate). */
function spinAt(t: number) {
  const step = 0.02;
  let a = 0;
  for (let x = 0; x < t; x += step) a += spinRate(x) * Math.min(step, t - x);
  return a;
}

const DEG = Math.PI / 180;

export function cosmosFrame(t: number): CosmosFrame {
  const z = zoomAt(t);
  const knocked = KNOCKED_TILT_DEG * DEG * smooth(ramp(t, THEIA_HITS, THEIA_HITS + 0.8));
  return {
    spark: smooth(ramp(t, 0.2, 0.9)) * (1 - ramp(t, 1.0, 1.25)),
    bang: 1 - Math.pow(1 - ramp(t, 1.0, 2.0), 3),
    heat: 1 - ramp(t, 1.1, 3.6),
    fog: smooth(ramp(t, 0.95, 1.3)) * (1 - smooth(ramp(t, 3.3, 4.2))),
    afterglow: smooth(ramp(t, 3.4, 4.1)) * (1 - smooth(ramp(t, 4.3, 5.4))),
    web: smooth(ramp(t, 4.0, 5.6)),
    stars: smooth(ramp(t, 4.8, 6.0)),
    galaxies: smooth(ramp(t, 5.4, 6.8)),
    spiral: smooth(ramp(t, 6.6, 8.2)),
    galaxySize: 0.03 * Math.exp(z - zoomAt(GALAXY_FROM)),
    galaxyAim: smooth(ramp(t, 6.2, 7.8)),
    deep: 1 - smooth(ramp(t, 8.7, 9.5)),
    system: smooth(ramp(t, 8.7, 9.5)) * (1 - smooth(ramp(t, 13.0, 13.5))),
    nursery: smooth(ramp(t, 8.7, 9.4)) * (1 - smooth(ramp(t, 10.2, 11.2))),
    collapse: smooth(ramp(t, 9.3, 10.7)),
    jets: smooth(ramp(t, 10.0, 10.5)) * (1 - smooth(ramp(t, 10.9, 11.6))),
    sun: smooth(ramp(t, 10.6, 11.3)),
    disk: smooth(ramp(t, 9.9, 11.0)),
    swarm: smooth(ramp(t, 10.75, 11.25)) * (1 - smooth(ramp(t, 11.6, 12.4))),
    giants: smooth(ramp(t, 10.9, 11.6)),
    rocky: smooth(ramp(t, 11.4, 12.2)),
    clear: smooth(ramp(t, 11.2, 12.4)),
    systemZoom: Math.exp(z - zoomAt(SYSTEM_FROM)),
    earth: smooth(ramp(t, 13.0, 13.5)),
    theia: smooth(ramp(t, 13.4, THEIA_HITS)) * (t < THEIA_HITS ? 1 : 0),
    impact: Math.max(0, t - THEIA_HITS),
    ring: smooth(ramp(t, 14.55, 15.2)) * (1 - smooth(ramp(t, 15.6, 16.6))),
    moon: smooth(ramp(t, 15.1, 16.0)),
    moonOrbit: ROCHE_LIMIT + 0.15 + 0.75 * smooth(ramp(t, 15.8, 18.0)),
    axis: smooth(ramp(t, 15.0, 15.6)) * (1 - smooth(ramp(t, 17.0, 17.6))),
    crust: smooth(ramp(t, 15.6, 16.8)),
    bombard: smooth(ramp(t, 15.4, 15.8)) * (1 - smooth(ramp(t, 16.6, 17.2))),
    clouds: smooth(ramp(t, 16.0, 17.0)),
    oceans: smooth(ramp(t, 16.3, 17.4)),
    descent: smooth(ramp(t, 17.3, COSMOS_SECONDS - 0.1)),
    settle: smooth(ramp(t, COSMOS_SECONDS - 0.8, COSMOS_SECONDS)),
    spin: spinAt(t),
    tilt: knocked + (EARTH_TILT_DEG * DEG - knocked) * smooth(ramp(t, 15.6, 17.4)) * (t > THEIA_HITS ? 1 : 0),
  };
}

/** The shader's uniform for each value of the frame. */
export const COSMOS_UNIFORMS: Record<string, keyof CosmosFrame> = {
  uSpark: "spark",
  uBang: "bang",
  uHeat: "heat",
  uFog: "fog",
  uAfter: "afterglow",
  uWeb: "web",
  uStars: "stars",
  uGal: "galaxies",
  uSpiral: "spiral",
  uGS: "galaxySize",
  uAim: "galaxyAim",
  uDeep: "deep",
  uSystem: "system",
  uNursery: "nursery",
  uCollapse: "collapse",
  uJets: "jets",
  uSun: "sun",
  uDisk: "disk",
  uSwarm: "swarm",
  uGiants: "giants",
  uRocky: "rocky",
  uClear: "clear",
  uZoom: "systemZoom",
  uEarth: "earth",
  uTheia: "theia",
  uImpact: "impact",
  uRing: "ring",
  uMoon: "moon",
  uMoonOrbit: "moonOrbit",
  uAxis: "axis",
  uCrust: "crust",
  uBombard: "bombard",
  uClouds: "clouds",
  uOceans: "oceans",
  uDescent: "descent",
  uSettle: "settle",
  uSpin: "spin",
  uTilt: "tilt",
};

/** QA: `?cosmosAt=9` holds the prologue at that second; `?cosmos=off` leaves it out. */
export function cosmosFlags(search: string): { off: boolean; hold: number | null } {
  const q = new URLSearchParams(search);
  const at = q.get("cosmosAt");
  const hold = at !== null && at !== "" && Number.isFinite(Number(at)) ? Math.min(COSMOS_SECONDS, Math.max(0, Number(at))) : null;
  return { off: q.get("cosmos") === "off" || q.has("genesisAt"), hold };
}
