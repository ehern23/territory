/**
 * The genesis: the first visit watches the territory build itself.
 *
 * Everything here is a pure function of one clock, in seconds. The director
 * (GenesisDirector) advances the clock and copies a frame of these values
 * into shader uniforms; nothing in the scene keeps state of its own, so a
 * skip is the same film played fast, and the last frame is exactly the
 * territory the app normally shows.
 *
 * On a first visit it follows the prologue (cosmos.ts: the Big Bang to the
 * young Earth), which ends on the open sea these plates arrive over.
 *
 *   0  the open sea (on a reduced-motion visit, white space)
 *   1  under it, plates converge, glowing along their seams
 *   5  the collision crumples and thickens the crust: the ranges heave up
 *      and breach the surface first, a chain of islands, then the whole
 *      block rises and the sea drains off it
 *   8  volcanoes erupt on the new land; ash darkens the crust into soil
 *  13  life comes ashore in the order it did: a green film over the
 *      ground (mosses and their kin), ferns, the first forests, then
 *      flowers, then grass; water finds the valley
 *  19  the account trees, one at a time
 *  28  the territory
 */

export type GenesisMode = "full" | "short" | "calm" | "off";

/** Length of the full film, seconds. */
export const GENESIS_SECONDS = 28;
/** A returning visitor joins the film here (the forest goes up, then the accounts)… */
export const SHORT_START = 14.1;
/** …and watches it this much faster: about seven seconds. */
export const SHORT_RATE = 2.0;
/** Reduced motion: a still frame of the territory clears from white, the greeting reads, done. */
export const CALM_SECONDS = 7.5;
/** A skip plays whatever is left of the film in about this long. */
export const SKIP_SECONDS = 1.3;

export const STORAGE_KEY = "territory.genesis.v1";
/** Set for one reload by "Watch the opening again": the full film plays even though it has been seen. */
export const REPLAY_KEY = "territory.genesis.replay";

export function clamp01(x: number) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
/** 0 before `a`, 1 after `b`, linear between. */
export function ramp(t: number, a: number, b: number) {
  return clamp01((t - a) / (b - a));
}
export function smooth(x: number) {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}
/** Smootherstep: no velocity or acceleration step at either end. */
export function smoother(x: number) {
  const t = clamp01(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
}
/** Arrives a little past its mark and settles back: things that grow. */
export function overshoot(x: number, amount = 1.4) {
  const t = clamp01(x) - 1;
  return 1 + (amount + 1) * t * t * t + amount * t * t;
}

/** What plays, given what is known about the visitor before the first frame. */
export function planGenesis(input: { flag: string | null; settle: boolean; reducedMotion: boolean; seen: boolean; replay?: boolean }): GenesisMode {
  if (input.flag === "off" || input.settle) return "off";
  if (input.reducedMotion) return "calm";
  if (input.flag === "full" || input.replay) return "full";
  if (input.flag === "short" || input.seen) return "short";
  return "full";
}

/**
 * The same decision as a script for the document head, so the loading veil is
 * the right colour from the first paint (white space for a first visit).
 */
export const GENESIS_BOOT_SCRIPT = `(function(){var m="full",r=false;try{r=sessionStorage.getItem("${REPLAY_KEY}")==="1";if(r)sessionStorage.removeItem("${REPLAY_KEY}")}catch(e){}try{var q=new URLSearchParams(location.search),f=q.get("genesis");if(f==="off"||q.has("settle"))m="off";else if(matchMedia("(prefers-reduced-motion: reduce)").matches)m="calm";else if(f==="full"||r)m="full";else if(f==="short"||localStorage.getItem("${STORAGE_KEY}")==="1")m="short"}catch(e){}document.documentElement.dataset.genesis=m})()`;

/** Where the clock starts and how fast it runs. */
export function genesisClock(mode: GenesisMode): { start: number; rate: number; end: number } {
  if (mode === "short") return { start: SHORT_START, rate: SHORT_RATE, end: GENESIS_SECONDS };
  if (mode === "calm") return { start: 0, rate: 1, end: CALM_SECONDS };
  if (mode === "off") return { start: GENESIS_SECONDS, rate: 1, end: GENESIS_SECONDS };
  return { start: 0, rate: 1, end: GENESIS_SECONDS };
}

export interface GenesisFrame {
  /** 1 white space … 0 the real sky and distance. */
  veil: number;
  /** Plates: 0 far apart … 1 locked. */
  plates: number;
  /** Relief: 0 a flat crust … 1 the ranges at full height. */
  rise: number;
  /** Molten glow along the seams and fissures. */
  heat: number;
  /** Eruption strength. */
  erupt: number;
  /** How far the eruption has run, 0-1 (lava reach, ash height). */
  eruptAge: number;
  /** Bare crust darkening into soil. */
  soil: number;
  /** Soil greening into the finished ground. */
  life: number;
  /** Rivers and the lake filling. */
  water: number;
  /** Boulders and deadfall, placed one at a time. */
  rocks: number;
  flowers: number;
  /** The first meadow is thick with flowers; it thins as the forest closes over it. */
  bloom: number;
  grass: number;
  ferns: number;
  /** The wild forest: 0 bare ground … 1 grown. */
  forest: number;
  /** 0 a bright late-morning sky for the building … 1 the visitor's own hour. */
  ownSky: number;
  /** Animals arrive once there is a forest to live in. */
  wildlife: number;
  /** How low the crust still sits, 1 on the sea floor (SINK_DEPTH below where it ends up) … 0 risen: it comes up through the surface. */
  sink: number;
  /** The sea: 1 while there is open water round the rising land … 0 gone. */
  sea: number;
}

/**
 * The sea's surface: at first just above the floor of the finished valley, so
 * that when the ranges have broken through and the block has risen, the sea
 * still lies in the basin between them; then, as the land keeps rising, the
 * sea falls back (SEA_DRAINED, below the lowest ground) and the floor emerges.
 */
export const SEA_LEVEL = 2;
export const SEA_DRAINED = -60;
/** How deep the crust starts below its final height: the plates converge under about 100 m of water. */
export const SINK_DEPTH = 95;

/** Where the sea's surface stands, for a frame's `sea` (1 the full sea … 0 drained). */
export const seaLevel = (sea: number) => SEA_DRAINED + (SEA_LEVEL - SEA_DRAINED) * sea;

export const FINISHED: GenesisFrame = {
  veil: 0,
  plates: 1,
  rise: 1,
  heat: 0,
  erupt: 0,
  eruptAge: 1,
  soil: 1,
  life: 1,
  water: 1,
  rocks: 1,
  flowers: 1,
  bloom: 0,
  grass: 1,
  ferns: 1,
  forest: 1,
  ownSky: 1,
  wildlife: 1,
  sink: 0,
  sea: 0,
};

/** The plates take this long to lock, from this second. */
export const PLATES_AT = 1.0;
export const PLATES_SECONDS = 5.4;
export const ERUPT_AT = 8.2;
export const ERUPT_UNTIL = 12.8;

/** The film at second `t`. */
export function genesisFrame(t: number, out: GenesisFrame = { ...FINISHED }): GenesisFrame {
  out.veil = 1 - smooth(ramp(t, 6.2, 11.6));
  out.plates = ramp(t, PLATES_AT, PLATES_AT + PLATES_SECONDS);
  out.rise = ramp(t, 5.3, 10.2);
  out.heat = smooth(ramp(t, 1.2, 3)) * 0.55 + smooth(ramp(t, 5.0, 6.4)) * 0.45 - smooth(ramp(t, 10.4, 13.6));
  out.heat = clamp01(out.heat);
  out.erupt = smooth(ramp(t, ERUPT_AT, ERUPT_AT + 0.7)) * (1 - smooth(ramp(t, 11.4, ERUPT_UNTIL)));
  out.eruptAge = ramp(t, ERUPT_AT, ERUPT_UNTIL);
  out.soil = ramp(t, 9.4, 13.6);
  // Life on land, in the order it came: a green film first (mosses, ~470 million years ago),
  // ferns, the first forests (~385 million), flowers (~130 million), grass (the last ~60 million).
  out.life = ramp(t, 12.6, 17.8);
  out.water = smooth(ramp(t, 13.4, 17));
  out.rocks = ramp(t, 10.4, 13.8);
  out.ferns = ramp(t, 13.7, 16.0);
  out.forest = ramp(t, 14.2, 21.6);
  out.flowers = ramp(t, 15.6, 17.7);
  out.bloom = 1 - smooth(ramp(t, 18.6, 25));
  out.grass = ramp(t, 16.4, 18.9);
  // Uplift: the crust rises off the sea floor as the plates crumple it. The ranges, tallest, break the surface
  // first (about 6 s); the valley floor is out by about 7; the last water drains from the lake's bed by about 8.
  out.sink = 1 - smooth(ramp(t, 4.6, 8.6));
  out.sea = 1 - smooth(ramp(t, 9.0, 12.4));
  out.ownSky = smoother(ramp(t, 9, 22));
  out.wildlife = t >= 24 ? 1 : 0;
  return out;
}

/** Reduced motion: the finished territory, clearing from white. */
export function calmFrame(t: number, out: GenesisFrame = { ...FINISHED }): GenesisFrame {
  Object.assign(out, FINISHED);
  out.veil = 1 - smooth(ramp(t, 0.3, 3.2));
  return out;
}

/** The flagship account rises first, close to the camera; the rest follow across the valley. */
export const ACCOUNTS_AT = 18.6;
const FLAGSHIP_SECONDS = 2.8;
const OTHERS_AT = 20.5;
const OTHERS_EVERY = 0.56;
const OTHER_SECONDS = 2.3;

/** Growth of the account tree in slot `index`, 0 (a seed) to 1 (grown). */
export function accountGrowth(t: number, index: number): number {
  if (index <= 0) return ramp(t, ACCOUNTS_AT, ACCOUNTS_AT + FLAGSHIP_SECONDS);
  const start = OTHERS_AT + (index - 1) * OTHERS_EVERY;
  return ramp(t, start, start + OTHER_SECONDS);
}

/** Scale of an account tree for a growth value: it shoots up, overshoots a touch and settles. */
export function accountScale(growth: number): number {
  if (growth <= 0) return 0;
  if (growth >= 1) return 1;
  return Math.max(0.0001, overshoot(growth, 1.1));
}

export type BeatId = "space" | "plates" | "fire" | "meadow" | "saplings" | "greeting";

export interface Beat {
  id: BeatId;
  from: number;
  to: number;
}

/**
 * The film's chapters. Nothing is written over them: the film is a wordless
 * time-lapse, and these only mark where it is (the accounts rising, from
 * "greeting", is when someone coming back is said hello to).
 */
export const BEATS: Beat[] = [
  { id: "space", from: 0.2, to: 4.4 },
  { id: "plates", from: 4.9, to: 8.4 },
  { id: "fire", from: 8.9, to: 12.6 },
  { id: "meadow", from: 13.1, to: 16.3 },
  { id: "saplings", from: 16.8, to: 19.8 },
  { id: "greeting", from: 20.3, to: GENESIS_SECONDS },
];

export function beatAt(mode: GenesisMode, t: number): BeatId | null {
  if (mode === "off") return null;
  // Once the white has mostly cleared: the greeting is drawn for a dark forest.
  if (mode === "calm") return t >= 2 ? "greeting" : null;
  if (mode === "short") return "greeting";
  for (const b of BEATS) if (t >= b.from && t < b.to) return b.id;
  return null;
}

/** Whether the picture is still mostly white: chrome and captions switch to ink. */
export function onPaper(frame: GenesisFrame) {
  return frame.veil > 0.45;
}

/**
 * How far the sky is turned from the visitor's own hour, in hours.
 *
 * The world is built in daylight whatever the hour is (a white void going
 * straight to midnight would hide everything that follows), and the sky then
 * turns to the visitor's real hour as the forest grows: the day itself is
 * part of the time-lapse. In the working day the turn is a couple of hours;
 * at night it is the short way round from late morning.
 */
export function skyOffsetHours(clockHours: number, ownSky: number): number {
  const build = clockHours >= 9.5 && clockHours <= 15.5 ? clockHours - 2.5 : 11.5;
  let d = build - clockHours;
  if (d > 12) d -= 24;
  if (d < -12) d += 24;
  return d * (1 - clamp01(ownSky));
}

/**
 * The two hours the falcon shows the forest in, by the sun: mid-morning and
 * mid-afternoon, when it stands about 25 degrees up. It comes from the side,
 * so every crown has a lit face and a shaded one, and there is still plenty
 * of it to read leaf colour by. At midday it stands behind the camera and the
 * valley goes flat.
 */
export const GUIDE_HOURS = { morning: 8.2, afternoon: 16 };

/**
 * How far to turn the sky, in hours, while the falcon is leading: to the
 * nearer of the two. `dst` is how far the clock runs ahead of the sun.
 */
export function guideOffsetHours(clockHours: number, dst = 0): number {
  const wrap = (d: number) => (d > 12 ? d - 24 : d < -12 ? d + 24 : d);
  const morning = wrap(GUIDE_HOURS.morning + dst - clockHours);
  const afternoon = wrap(GUIDE_HOURS.afternoon + dst - clockHours);
  return Math.abs(morning) < Math.abs(afternoon) ? morning : afternoon;
}
