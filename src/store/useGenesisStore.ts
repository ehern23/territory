import { create } from "zustand";
import { STORAGE_KEY, planGenesis, type BeatId, type GenesisMode } from "@/three/genesis/timeline";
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
  running: boolean;
  beat: BeatId | null;
  /** The frame is mostly white space. */
  paper: boolean;
  /** Called once the page has hydrated: until then the store reads as "no film", like the server's. */
  boot: () => void;
  raiseCurtain: () => void;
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
  return planGenesis({ flag: q.get("genesis"), settle: q.has("settle"), reducedMotion, seen, round: q.has("round") });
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
  running: false,
  beat: null,
  paper: false,
  boot: () => set({ mode, running: genesis.running, paper: genesis.running && (mode === "full" || mode === "calm") }),
  raiseCurtain: () => set({ curtainUp: true }),
  set: (patch) => set(patch),
}));
