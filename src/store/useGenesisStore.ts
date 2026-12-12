import { create } from "zustand";
import { REPLAY_KEY, STORAGE_KEY, planGenesis, type BeatId, type GenesisMode } from "@/three/genesis/timeline";
import { genesis } from "@/three/genesis/genesisState";

/**
 * What the page needs to know about the genesis (three/genesis): which
 * version plays, which line of the script is up, and whether the picture is
 * still white, so text and chrome can be ink instead of paper. The film itself
 * lives in shader uniforms; this changes a handful of times per visit.
 */

interface GenesisStore {
  mode: GenesisMode;
  /** The loading veil has lifted: the film may start. */
  curtainUp: boolean;
  sceneReady: boolean;
  /** The prologue (Big Bang to the young Earth) has handed over, or is not playing: the film may start. */
  cosmosDone: boolean;
  running: boolean;
  beat: BeatId | null;
  /** The frame is mostly white space. */
  paper: boolean;
  /** Called once the page has hydrated: until then the store reads as "no film", like the server's. */
  boot: () => void;
  raiseCurtain: () => void;
  endCosmos: () => void;
  set: (patch: Partial<Pick<GenesisStore, "running" | "beat" | "paper">>) => void;
}

/**
 * The version chosen before first paint (see GENESIS_BOOT_SCRIPT in the
 * layout), or worked out here when that script did not run.
 */
function initialMode(): GenesisMode {
  if (typeof window === "undefined") return "off";
  const booted = document.documentElement.dataset.genesis;
  if (booted === "full" || booted === "short" || booted === "calm" || booted === "off") return booted;
  const q = new URLSearchParams(window.location.search);
  let seen = false;
  let reducedMotion = false;
  try {
    seen = window.localStorage.getItem(STORAGE_KEY) === "1";
    reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    // Storage can be blocked: the visitor simply sees the film again.
  }
  return planGenesis({ flag: q.get("genesis"), settle: q.has("settle"), reducedMotion, seen });
}

/**
 * "Watch the opening again": reload into the full film. The app assumes the
 * opening plays once per page, so a fresh page is the honest way to see it
 * exactly as a first visitor does. The visitor's data and seller are kept;
 * the address loses only the flags that would stop the film.
 */
export function replayOpening() {
  const url = new URL(window.location.href);
  for (const k of ["genesis", "genesisAt", "settle"]) url.searchParams.delete(k);
  try {
    window.sessionStorage.setItem(REPLAY_KEY, "1");
  } catch {
    // No session storage: ask for the film in the address instead.
    url.searchParams.set("genesis", "full");
  }
  if (url.href === window.location.href) window.location.reload();
  else window.location.replace(url.href);
}

/** Remember that this visitor has watched (or skipped) the film. */
export function markGenesisSeen() {
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // ignore
  }
}

const mode = initialMode();
genesis.mode = mode;
genesis.running = mode !== "off";

export const useGenesisStore = create<GenesisStore>((set) => ({
  mode: "off",
  curtainUp: false,
  sceneReady: false,
  cosmosDone: true,
  running: false,
  beat: null,
  paper: false,
  boot: () => set({ mode, running: genesis.running, paper: genesis.running && (mode === "full" || mode === "calm"), cosmosDone: mode !== "full" }),
  raiseCurtain: () => set({ curtainUp: true }),
  endCosmos: () => set({ cosmosDone: true }),
  set: (patch) => set(patch),
}));
