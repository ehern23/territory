import { create } from "zustand";

/**
 * Optional sound, off until the viewer turns it on. Everything is made with
 * Web Audio at run time, so there are no files to download: a soft wind bed,
 * rain when the weather turns, birdsong by day (an owl at night) that follows
 * the wildlife slider, quiet taps for controls and a small chime when an
 * account grows, sets fruit or sends a signal.
 */

const KEY = "territory.sound.v1";

export interface Ambience {
  night: boolean;
  /** 0 calm … 1 storm. */
  wind: number;
  /** 0 dry … 1 downpour. */
  rain: number;
  /** Wildlife slider, 0-1. */
  life: number;
  /** Birdsong from the accounts in view, 0-1 (see domain/forestCues); 0.5 is neutral. */
  chorus: number;
  /** The elk rut is on in this forest (from its ecology profile): now and then a bull bugles. */
  rut: boolean;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let windGain: GainNode | null = null;
let windFilter: BiquadFilterNode | null = null;
let rainGain: GainNode | null = null;
let windShelter: GainNode | null = null;
let waterGain: GainNode | null = null;
let waterPan: StereoPannerNode | null = null;
let noise: AudioBuffer | null = null;
let gustTimer = 0;
let callTimer = 0;
let ambience: Ambience = { night: false, wind: 0.2, rain: 0, life: 0.5, chorus: 0.5, rut: false };

const MASTER = 0.9;

function readPref(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

function noiseBuffer(c: AudioContext, brown: boolean): AudioBuffer {
  const len = c.sampleRate * 4;
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      } else d[i] = w * 0.5;
    }
    // Cross-fade the loop point so the bed never clicks.
    const fade = Math.floor(c.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[i] = d[i] * k + d[len - fade + i] * (1 - k);
    }
  }
  return buf;
}

function build(): AudioContext | null {
  if (ctx) return ctx;
  const AC = typeof window !== "undefined" ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  if (!AC) return null;
  const c = new AC();
  ctx = c;
  master = c.createGain();
  master.gain.value = 0;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -18;
  master.connect(comp).connect(c.destination);

  const wind = c.createBufferSource();
  wind.buffer = noiseBuffer(c, true);
  wind.loop = true;
  windFilter = c.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 420;
  windFilter.Q.value = 0.7;
  windGain = c.createGain();
  windGain.gain.value = 0;
  windShelter = c.createGain();
  wind.connect(windFilter).connect(windGain).connect(windShelter).connect(master);
  wind.start();

  const rain = c.createBufferSource();
  rain.buffer = noise = noiseBuffer(c, false);
  rain.loop = true;
  const hp = c.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 1800;
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 7000;
  rainGain = c.createGain();
  rainGain.gain.value = 0;
  rain.connect(hp).connect(lp).connect(rainGain).connect(master);
  rain.start();

  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else if (useSoundStore.getState().on) void ctx.resume();
  });
  return c;
}

/** Open the river bus only on first approach. Reuse the rain buffer with a
 * different playback rate and filter so the layers do not move together. */
export function setTrailMix(water: number, pan: number, shelter: number) {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  windShelter?.gain.setTargetAtTime(1 - shelter * 0.65, t, 0.32);
  if (!waterGain && water > 0 && noise && useSoundStore.getState().on) {
    const river = ctx.createBufferSource();
    river.buffer = noise;
    river.loop = true;
    river.playbackRate.value = 0.67;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 830;
    filter.Q.value = 0.5;
    waterGain = ctx.createGain();
    waterGain.gain.value = 0;
    river.connect(filter).connect(waterGain);
    if (ctx.createStereoPanner) {
      waterPan = ctx.createStereoPanner();
      waterGain.connect(waterPan).connect(master);
    } else waterGain.connect(master);
    river.start();
  }
  waterGain?.gain.setTargetAtTime(water * 0.16, t, 0.16);
  waterPan?.pan.setTargetAtTime(pan, t, 0.09);
}

function rustle(at: number, hz: number, peak: number, duration: number, pan: number) {
  if (!ctx || !master || !noise) return;
  const grain = ctx.createBufferSource();
  grain.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(hz, at);
  filter.frequency.exponentialRampToValueAtTime(hz * 0.48, at + duration);
  filter.Q.value = 0.82;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(peak, at + duration * 0.18);
  env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  grain.connect(filter).connect(env);
  if (ctx.createStereoPanner) {
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    env.connect(stereo).connect(master);
  } else env.connect(master);
  grain.start(at, Math.random() * 3, duration);
}

export function playStep(surface: "duff" | "stone" | "water", side: number, effort: number) {
  if (!ctx || ctx.state !== "running" || !useSoundStore.getState().on) return;
  const t = ctx.currentTime;
  const pan = side * 0.16;
  const strength = (0.7 + effort * 0.3) * (0.9 + Math.random() * 0.2);
  const wet = surface === "water", hard = surface === "stone";
  envTone(hard ? 185 : 115, t, 0.13, strength * 0.027, { to: 55, pan });
  rustle(t, hard ? 3100 : wet ? 1100 : 820, strength * 0.2, hard ? 0.09 : 0.16, pan);
  if (!hard) rustle(t + 0.045, wet ? 3900 : 2400, strength * (wet ? 0.11 : 0.044), wet ? 0.28 : 0.14, pan);
}

export function playWingbeat(distance: number, pan: number) {
  if (!ctx || ctx.state !== "running" || !useSoundStore.getState().on || distance >= 18) return;
  const strength = (1 - distance / 18) ** 2;
  rustle(ctx.currentTime, 450, 0.34 * strength, 0.21, Math.max(-1, Math.min(1, pan)));
}

/** Wind breathes: every so often it swells and eases with a new colour. */
function gust() {
  if (!ctx || !windGain || !windFilter || !rainGain) return;
  const t = ctx.currentTime;
  const a = ambience;
  const swell = 0.6 + Math.random() * 0.8;
  windGain.gain.setTargetAtTime((0.035 + 0.11 * a.wind) * swell, t, 1.6);
  windFilter.frequency.setTargetAtTime(260 + 520 * a.wind + Math.random() * 260, t, 2.2);
  rainGain.gain.setTargetAtTime(0.11 * a.rain * (0.9 + Math.random() * 0.2), t, 1.2);
  gustTimer = window.setTimeout(gust, 2200 + Math.random() * 3000);
}

function envTone(freq: number, at: number, dur: number, peak: number, opts: { type?: OscillatorType; to?: number; pan?: number } = {}) {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  o.type = opts.type ?? "sine";
  o.frequency.setValueAtTime(freq, at);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, at + dur * 0.8);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.02, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  let out: AudioNode = g;
  if (opts.pan !== undefined && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = opts.pan;
    g.connect(p);
    out = p;
  }
  o.connect(g);
  out.connect(master);
  o.start(at);
  o.stop(at + dur + 0.05);
}

/** A small songbird phrase somewhere in the canopy. */
function bird() {
  if (!ctx) return;
  const t = ctx.currentTime + 0.02;
  const pan = Math.random() * 1.6 - 0.8;
  const base = 2600 + Math.random() * 1600;
  const notes = 2 + Math.floor(Math.random() * 4);
  const loud = 0.006 + Math.random() * 0.01;
  for (let i = 0; i < notes; i++) {
    const f = base * (1 + (Math.random() - 0.4) * 0.25);
    envTone(f, t + i * (0.09 + Math.random() * 0.05), 0.08, loud, { to: f * (1.15 + Math.random() * 0.3), pan });
  }
}

/** A bull elk's bugle from across the valley: a low grunt that climbs to a long, high whistle and falls away. */
function bugle() {
  if (!ctx) return;
  const t = ctx.currentTime + 0.02;
  const pan = Math.random() * 1.4 - 0.7;
  const loud = 0.008 + Math.random() * 0.004;
  envTone(220, t, 0.35, loud * 0.6, { to: 520, pan });
  envTone(900, t + 0.3, 1.1, loud, { to: 1650, pan });
  envTone(1650, t + 1.35, 0.7, loud * 0.7, { to: 700, pan });
}

/** Two low notes from far off. */
function owl() {
  if (!ctx) return;
  const t = ctx.currentTime + 0.02;
  const pan = Math.random() * 1.2 - 0.6;
  envTone(410, t, 0.5, 0.012, { to: 380, pan });
  envTone(400, t + 0.65, 0.8, 0.01, { to: 360, pan });
}

function call() {
  const life = ambience.life;
  if (ctx && life > 0) {
    if (ambience.night) {
      if (Math.random() < 0.5) owl();
    } else if (ambience.rut && ambience.rain < 0.6 && Math.random() < 0.08) bugle();
    else if (ambience.rain < 0.6 && Math.random() < 0.3 + 1.4 * ambience.chorus) bird();
  }
  // More life, more voices; nothing at all when the slider is empty.
  // Accounts with fresh news sing more; a cold account's glade is nearly silent.
  const rate = ambience.night ? 0.08 : (0.1 + 0.6 * life) * (0.25 + 1.5 * ambience.chorus);
  const wait = life > 0 ? (2000 + Math.random() * 6000) / Math.max(0.15, rate * 2) : 4000;
  callTimer = window.setTimeout(call, wait);
}

function start() {
  const c = build();
  if (!c || !master) return;
  void c.resume();
  master.gain.cancelScheduledValues(c.currentTime);
  master.gain.setTargetAtTime(MASTER, c.currentTime, 0.6);
  window.clearTimeout(gustTimer);
  window.clearTimeout(callTimer);
  gust();
  callTimer = window.setTimeout(call, 1500);
}

function stop() {
  if (!ctx || !master) return;
  const c = ctx;
  master.gain.setTargetAtTime(0, c.currentTime, 0.25);
  window.clearTimeout(gustTimer);
  window.clearTimeout(callTimer);
  window.setTimeout(() => {
    if (!useSoundStore.getState().on) void c.suspend();
  }, 1200);
}

export function setAmbience(a: Partial<Ambience>) {
  ambience = { ...ambience, ...a };
}

/** A soft tick for a control. */
export function playTap() {
  if (!ctx || !useSoundStore.getState().on) return;
  const t = ctx.currentTime;
  envTone(1240, t, 0.07, 0.018, { type: "triangle", to: 880 });
}

const CHIME: Record<"growth" | "fruit" | "signal", number[]> = {
  growth: [523.25, 783.99],
  fruit: [659.25, 987.77, 1318.5],
  signal: [1174.66],
};

/** A bell-like answer when something good happens to an account. */
export function playChime(kind: keyof typeof CHIME) {
  if (!ctx || !useSoundStore.getState().on) return;
  const t = ctx.currentTime + 0.01;
  CHIME[kind].forEach((f, i) => {
    envTone(f, t + i * 0.11, 1.4, 0.03 / (1 + i * 0.3));
    envTone(f * 2.01, t + i * 0.11, 0.6, 0.006);
  });
}

interface SoundStore {
  on: boolean;
  toggle: () => void;
}

export const useSoundStore = create<SoundStore>((set, get) => ({
  on: false,
  toggle: () => {
    const on = !get().on;
    try {
      window.localStorage.setItem(KEY, on ? "on" : "off");
    } catch {
      // Not remembered; it still applies for this visit.
    }
    set({ on });
    if (on) start();
    else stop();
  },
}));

/**
 * Browsers only start audio from a gesture. If sound was left on last time,
 * it resumes with the first tap or key press of this visit.
 */
export function restoreSound() {
  if (!readPref() || useSoundStore.getState().on) return;
  useSoundStore.setState({ on: true });
  const resume = () => {
    window.removeEventListener("pointerdown", resume, true);
    window.removeEventListener("keydown", resume, true);
    if (useSoundStore.getState().on) start();
  };
  window.addEventListener("pointerdown", resume, true);
  window.addEventListener("keydown", resume, true);
}

// A call placed at a visible flock. Avoid stacking sounds from adjacent groups.
let nextFlock=0
export function passingFlock(pan:number,distance:number){
 if(!ctx||!useSoundStore.getState().on||ambience.night||distance>110||ctx.currentTime<nextFlock)return
 const t=ctx.currentTime
 nextFlock=t+6
 const level=0.022*(1-distance/110)
 envTone(2330,t,0.19,level,{pan,to:3140})
 envTone(3250,t+0.22,0.29,level*.7,{pan,to:2190})
}
