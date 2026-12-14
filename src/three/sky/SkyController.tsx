"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useSkyStore } from "@/store/useSkyStore";
import { guided } from "@/store/useGuideStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useBiomeStore } from "@/store/useBiomeStore";
import { useWildlifeStore } from "@/store/useWildlifeStore";
import { BIOMES } from "../biomes/biomes";
import { floraDebug } from "../flora/floraMaterials";
import { celestial, clockFromDate, dstOffsetHours, partOfDay, type Celestial } from "./celestial";
import { composeSky, sky, syncSkyUniforms } from "./skyState";
import { auroraTonight, nightIndex } from "./aurora";
import { genesis } from "../genesis/genesisState";
import { guideOffsetHours, skyOffsetHours } from "../genesis/timeline";
import { WEATHER, autoWeather, emptyWeather, type WeatherKind, type WeatherParams } from "./weather";

/**
 * Drives the sky once per frame: the seller's clock (or a scrubbed hour, or a
 * time-lapse) places the sun and moon, the forecast (or a pinned condition)
 * sets the weather, and the two are composed into the shared sky state.
 *
 * While the falcon is leading, a visitor on their own clock is shown the
 * forest in slanting morning or afternoon sun, and the sky turns to their
 * real hour as they are set free. An hour they picked themselves is left alone.
 *
 * Weather changes ease over several seconds; lightning comes in short,
 * irregular bursts during storms.
 */

/** A full day passes in two minutes of time-lapse. */
const LAPSE_HOURS_PER_SECOND = 24 / 120;

import {floraGlobals} from "../flora/floraMaterials"
import {tidal} from "../biomes/level"
import {moonAge} from "./celestial"
import {coastalClock,reconcileTide} from "../biomes/tides"
export function SkyController() {
  const cel = useRef<Celestial | null>(null);
  const current = useMemo<WeatherParams>(() => ({ ...WEATHER.fair }), []);
  const target = useMemo<WeatherParams>(() => emptyWeather(), []);
  const composed = useMemo<WeatherParams>(() => emptyWeather(), []);
  const state = useRef({
    lapseOffset: 0,
    displayHours: -1,
    readoutAt: 0,
    kind: "fair" as WeatherKind,
    nextStrike: 4,
    strikes: 0,
    first: true,
    aurora: 0,
    /** 1 while the falcon is leading and the sky is held at its hour. */
    held: 0,
  });

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const { timeMode, manualHours, weatherMode } = useSkyStore.getState();
    const s = state.current;
    const now = new Date();
    const clockHours = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;

    let hours = clockHours;
    if (timeMode === "manual") {
      // Glide to a scrubbed hour rather than jumping.
      if (s.displayHours < 0) s.displayHours = manualHours;
      let diff = manualHours - s.displayHours;
      if (diff > 12) diff -= 24;
      if (diff < -12) diff += 24;
      s.displayHours = floraDebug.settle ? manualHours : (s.displayHours + diff * Math.min(1, dt * 4) + 24) % 24;
      hours = s.displayHours;
      s.lapseOffset = hours - clockHours;
    } else if (timeMode === "timelapse") {
      s.lapseOffset += dt * LAPSE_HOURS_PER_SECOND;
      hours = (((clockHours + s.lapseOffset) % 24) + 24) % 24;
      s.displayHours = hours;
    } else {
      s.lapseOffset = 0;
      s.displayHours = hours;
    }

    // Genesis: the world is built in daylight, and the sky turns to this hour as the forest grows.
    const building = genesis.running && genesis.mode === "full";
    const ownHours = hours;
    const grown = building ? genesis.frame.ownSky : 1;
    const hold = timeMode === "live" && guided() ? 1 : 0;
    const snap = s.first || floraDebug.settle || useTerritoryStore.getState().reducedMotion;
    s.held = snap ? hold : s.held + Math.sign(hold - s.held) * Math.min(Math.abs(hold - s.held), dt / (hold ? 3 : 9));
    const held = s.held * s.held * (3 - 2 * s.held);
    let turn = building ? skyOffsetHours(hours, grown) : 0;
    if (held > 0) {
      const lead = guideOffsetHours(hours, dstOffsetHours(now)) * held;
      // Both the same way round the clock, or the build would pass through the night between them.
      if (turn * lead < 0 && Math.abs(turn - lead) > 12) turn += 24 * Math.sign(lead);
      turn += lead * grown;
    }
    if (turn) hours = (((hours + turn) % 24) + 24) % 24;

    const clock = clockFromDate(now, hours);
    const biome=useBiomeStore.getState().biome;
    const sea=tidal(biome);
    if(sea){
     const elapsed=timeMode==="timelapse"?s.lapseOffset:hours-clockHours
     clock.moonAge=moonAge(new Date(now.getTime()+elapsed*3600000))
    }
    cel.current = celestial(clock, cel.current ?? undefined);

    // Weather: the forecast follows the (possibly accelerated) clock.
    const absHours = now.getTime() / 3_600_000 - now.getTimezoneOffset() / 60 + (ownHours - clockHours);
    if (weatherMode === "auto") {
      const f = autoWeather(absHours, target);
      s.kind = f.kind;
    } else {
      Object.assign(target, WEATHER[weatherMode] ?? WEATHER.fair);
      s.kind = weatherMode;
    }
    const ease = s.first || floraDebug.settle ? 1 : Math.min(1, dt * 0.45);
    for (const k of Object.keys(target) as (keyof WeatherParams)[]) current[k] += (target[k] - current[k]) * ease;
    s.first = false;

    // Lightning: bursts of one to three strikes, a few seconds apart.
    if (current.lightning > 0.5 && !building && s.held === 0) {
      s.nextStrike -= dt;
      if (s.nextStrike <= 0) {
        sky.flash = 0.7 + Math.random() * 0.5;
        s.strikes = Math.random() < 0.45 ? 1 + Math.floor(Math.random() * 2) : 0;
        s.nextStrike = s.strikes > 0 ? 0.12 + Math.random() * 0.2 : 4 + Math.random() * 9;
      }
    }
    sky.flash *= Math.exp(-dt * 9);

    // Northern lights: tonight's roll of the dice (sky/aurora), eased in and
    // out so a display gathers over a minute rather than switching on.
    const auroraTarget = auroraTonight(nightIndex(absHours), useWildlifeStore.getState().aurora);
    s.aurora += (auroraTarget - s.aurora) * (floraDebug.settle ? 1 : Math.min(1, dt * 0.25));
    sky.aurora = sea ? 0 : s.aurora;

    // The biome's own air: redwood fog, sea haze.
    Object.assign(composed, current);
    composed.haze = Math.min(1, current.haze + BIOMES[useBiomeStore.getState().biome].haze);
    if(!sea){
     const {x:fall,y:ice,z:spring}=floraGlobals.uSeasons.value
     composed.cover+= (1-composed.cover)*(.89*ice+.27*spring+.19*fall)
     composed.heavy+=(1-composed.heavy)*.45*ice
     composed.rain*=1-ice
     composed.haze+=(1-composed.haze)*(.32*ice+.09*spring)
     composed.wind+=.36*fall
    }
    if (building || held > 0) {
      // …and under a clear sky: the weather arrives with the visitor's hour.
      const own = grown * (1 - held);
      for (const k of Object.keys(composed) as (keyof WeatherParams)[]) composed[k] = WEATHER.clear[k] + (composed[k] - WEATHER.clear[k]) * own;
    }
    composeSky(cel.current, composed);
    coastalClock.tide=reconcileTide(clock.solarHours,sky.moonPhase)
    if(biome==="mangrove"){
      const warmth=Math.exp(-Math.pow((sky.sunDir.y-.04)/.17,2))*(1-.65*composed.heavy)
      sky.horizon.r+=.28*warmth
      sky.horizon.g*=1-.32*warmth
      sky.zenith.r+=.087*warmth
      sky.zenith.b+=.1*warmth
    }
    syncSkyUniforms();

    // UI readout, a few times a second.
    s.readoutAt -= dt;
    if (s.readoutAt <= 0) {
      s.readoutAt = 0.25;
      const auroraVisible = sky.aurora * sky.night * (1 - sky.weather.cover) > 0.35;
      const label = auroraVisible ? "Northern lights" : partOfDay(clock.solarHours, sky.sunElevationDeg);
      const prev = useSkyStore.getState().readout;
      const rounded = Math.round(ownHours * 60) / 60;
      if (prev.label !== label || prev.weather !== s.kind || Math.abs(prev.hours - rounded) > 1 / 120) {
        useSkyStore.getState().setReadout({ hours: rounded, label, weather: s.kind, night: sky.night > 0.5 });
      }
    }
  });
  return null;
}
