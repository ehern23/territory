/**
 * What this device could hold last time, so a visit starts there instead of
 * starting too heavy and stepping down again. After a visit that held steady
 * it tries one step sharper; if that is too much it steps back and doesn't try
 * again for two weeks. Kept per forest and window size, on this device only.
 */

/** Steps down from full sharpness, each 15% off the resolution. LOW also thins the ground cover. */
export interface Quality {
  steps: number;
  low: boolean;
}
export interface Memory extends Quality {
  /** It ran at this without having to step down. */
  steady: boolean;
  /** When a sharper setting was last tried and didn't hold. */
  failed?: number;
}

export const FULL: Quality = { steps: 0, low: false };
const RETRY = 14 * 86_400_000;
const MOST_STEPS = 8;
const KEY = "territory.quality.v1";

/** Raise when the scene gets much heavier or lighter, so old answers aren't trusted. */
const SCENE = 1;

export const scaleOf = (q: Quality) => 0.85 ** q.steps;

const up = (q: Quality): Quality => (q.low ? { steps: q.steps, low: false } : { steps: Math.max(0, q.steps - 1), low: false });
const full = (q: Quality) => !q.low && q.steps === 0;

/** Where to start. `trying` is set when it is one step sharper than what is known to hold. */
export function startAt(m: Memory | null, now: number): Quality & { trying: boolean } {
  if (!m) return { ...FULL, trying: false };
  const trying = m.steady && !full(m) && !(m.failed && now - m.failed < RETRY);
  return { ...(trying ? up(m) : { steps: m.steps, low: m.low }), trying };
}

/** It had to step down to `q`. */
export function steppedDown(m: Memory | null, q: Quality, trying: boolean, now: number): Memory {
  const failed = trying ? now : m?.failed;
  return { ...q, steady: false, ...(failed && { failed }) };
}

/** It has run long enough at `q` without stepping down. */
export function heldAt(m: Memory | null, q: Quality): Memory {
  return { ...q, steady: true, ...(m?.failed && { failed: m.failed }) };
}

export function placeKey(biome: string, width: number, height: number, touch: boolean, device: number): string {
  const size = Math.round(2 * Math.log2(Math.max(1, width * height)));
  return `${SCENE}:${biome}:${touch ? "touch" : "mouse"}:${size}@${device}`;
}

type StoragePort = Pick<Storage, "getItem" | "setItem">;

function all(storage: StoragePort): Record<string, Memory> {
  const saved = JSON.parse(storage.getItem(KEY) ?? "{}") as unknown;
  return saved && typeof saved === "object" && !Array.isArray(saved) ? (saved as Record<string, Memory>) : {};
}

export function recall(place: string, storage: () => StoragePort = () => window.localStorage): Memory | null {
  try {
    const m = all(storage())[place];
    const ok = m && Number.isInteger(m.steps) && m.steps >= 0 && m.steps <= MOST_STEPS && typeof m.low === "boolean" && typeof m.steady === "boolean";
    return ok && (m.failed === undefined || Number.isFinite(m.failed)) ? m : null;
  } catch {
    return null;
  }
}

export function keep(place: string, m: Memory, storage: () => StoragePort = () => window.localStorage) {
  try {
    const port = storage();
    let saved: Record<string, Memory> = {};
    try {
      saved = all(port);
    } catch {
      // Unreadable: start it again.
    }
    // The newest few places: a window dragged through many sizes shouldn't grow this for ever.
    const rest = Object.entries(saved).filter(([k]) => k !== place).slice(-11);
    port.setItem(KEY, JSON.stringify(Object.fromEntries([...rest, [place, m]])));
  } catch {
    // Not remembered; the next visit finds its own level.
  }
}
