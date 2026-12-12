"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { markGenesisSeen, useGenesisStore } from "@/store/useGenesisStore";
import { accountIds, accountPosition } from "../layout";
import { FINISHED, SKIP_SECONDS, beatAt, calmFrame, genesisClock, genesisFrame, onPaper } from "./timeline";
import { applyGenesisFrame, genesis, genesisUniforms } from "./genesisState";
import { getVolcanoes } from "./volcanoes";
import { Eruption } from "./Eruption";

/** QA aid: `?genesisAt=12.5` (with `?genesis=full`) holds the film at that second, for screenshots in slow browsers. */
const HOLD_AT = (() => {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("genesisAt");
  return v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
})();

/** The film's progress bar, written directly so React never renders per frame. */
export const genesisDom: { bar: HTMLElement | null } = { bar: null };

/**
 * Runs the genesis: advances the one clock, turns it into a frame of the
 * film, and copies that into the shared uniforms. It mounts first in the
 * scene, so every other useFrame this frame sees the same moment.
 *
 * Any interaction sets `introDone`; the film then plays what is left in about
 * a second (the forest still grows in, just quickly) while the camera flies
 * to the overview. Reaching the end sets `introDone` itself.
 */
export function GenesisDirector() {
  // The version was settled before the page hydrated (see useGenesisStore).
  const mode = genesis.mode;
  const running = useGenesisStore((s) => s.running);
  const clock = useRef({ ...genesisClock(mode), t: genesisClock(mode).start, frames: 0, skipping: false });

  // Before anything is drawn: the first frame of the film, not the finished territory.
  useEffect(() => {
    const [a, b, c] = getVolcanoes();
    genesisUniforms.uGenVolcano.value[0].copy(a);
    genesisUniforms.uGenVolcano.value[1].copy(b);
    genesisUniforms.uGenVolcano.value[2].copy(c);
    if (mode === "off") return;
    if (!genesis.running) return;
    genesis.t = clock.current.t;
    genesis.frame = mode === "calm" ? calmFrame(genesis.t, genesis.frame) : genesisFrame(genesis.t, genesis.frame);
    applyGenesisFrame(genesis.frame, true);
    return () => {
      // Never leave the world half-built behind an unmount (a context loss); a remount picks the film up again.
      applyGenesisFrame(FINISHED, false);
    };
  }, [mode]);

  useFrame((_, rawDt) => {
    if (!genesis.running) return;
    const c = clock.current;
    const store = useGenesisStore.getState();
    const territory = useTerritoryStore.getState();

    // Growth spreads from the flagship's glade (a new seller moves it).
    const ids = accountIds();
    if (ids.length) {
      const p = accountPosition(ids[0]);
      genesisUniforms.uGenOrigin.value.set(p.x, p.z);
    }

    // The film waits for the loading veil and the prologue (components/Cosmos), and for the first frames (shader compiles) to pass.
    c.frames++;
    const waiting = !store.curtainUp || !store.cosmosDone || c.frames < 6;
    if (territory.introDone && !c.skipping) {
      c.skipping = true;
      c.rate = Math.max(c.rate, (c.end - c.t) / SKIP_SECONDS);
      if (mode === "full") markGenesisSeen();
    }
    // Playback never jumps a beat on a slow frame; a skip keeps to the wall clock however slow the device is.
    if (!waiting || c.skipping) c.t = Math.min(c.end, c.t + Math.min(rawDt, c.skipping ? 0.25 : 0.05) * c.rate);
    if (HOLD_AT !== null && !c.skipping) c.t = Math.min(c.end - 0.01, Math.max(c.start, HOLD_AT));

    genesis.t = c.t;
    const frame = mode === "calm" ? calmFrame(c.t, genesis.frame) : genesisFrame(c.t, genesis.frame);
    applyGenesisFrame(frame, true);

    const beat = waiting ? null : beatAt(mode, c.t);
    const paper = onPaper(frame);
    if (beat !== store.beat || paper !== store.paper) store.set({ beat, paper });
    if (genesisDom.bar) genesisDom.bar.style.transform = `scaleX(${((c.t - c.start) / Math.max(0.001, c.end - c.start)).toFixed(4)})`;

    if (c.t >= c.end) {
      genesis.running = false;
      Object.assign(genesis.frame, FINISHED);
      applyGenesisFrame(FINISHED, false);
      store.set({ running: false, beat: null, paper: false });
      if (mode === "full") markGenesisSeen();
      if (!territory.introDone) territory.setIntroDone();
    }
  }, -1);

  return running && mode === "full" ? <Eruption /> : null;
}
