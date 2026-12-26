import { create } from "zustand";
import { LAST_STOP, ZOOM_SECONDS, stopAt, stopTime, type ZoomPlan } from "@/domain/zoom";
import { useExploreStore } from "./useExploreStore";
import { guided, useGuideStore } from "./useGuideStore";
import { useTerritoryStore } from "./useTerritoryStore";

/**
 * The unbroken zoom, while it is on screen. The panels stand aside through
 * the guide store, like any time something else is leading.
 */
interface ZoomStore {
  plan: ZoomPlan | null;
  playing: boolean;
}

export const useZoomStore = create<ZoomStore>(() => ({ plan: null, playing: false }));

/**
 * The zoom's own clock, in seconds. Kept out of the store because it moves
 * every frame: the camera advances it, the captions and scale bar read it.
 * With a `goal` it runs there quickly, in either direction, and stops.
 */
export const zoomClock = { t: 0, goal: null as number | null, metresPerPixel: 1 };

const clamp = (t: number) => Math.min(ZOOM_SECONDS, Math.max(0, t));

export function startZoom(plan: ZoomPlan | null): boolean {
  const s = useTerritoryStore.getState();
  if (!plan || guided()) return false;
  if (useExploreStore.getState().active) useExploreStore.getState().exit();
  if (!s.introDone) s.setIntroDone();
  if (s.mode === "account") s.returnToForest();
  zoomClock.t = 0;
  zoomClock.goal = null;
  useGuideStore.getState().set({ stage: "zoom", shot: null });
  // Without motion each stop is a still, and the viewer turns the pages.
  useZoomStore.setState({ plan, playing: !s.reducedMotion });
  return true;
}

export function closeZoom() {
  if (!useZoomStore.getState().plan) return;
  useZoomStore.setState({ plan: null, playing: false });
  if (useGuideStore.getState().stage === "zoom") useGuideStore.getState().set({ stage: null, shot: null });
}

/** Leave the zoom at the fruit, with that deal's panel open. */
export function openZoomDeal() {
  const plan = useZoomStore.getState().plan;
  if (!plan) return;
  closeZoom();
  useTerritoryStore.getState().enterAccount(plan.accountId);
  useTerritoryStore.getState().selectOpportunity(plan.dealId);
}

/** Run to a stop and wait there. */
export function zoomTo(stop: number) {
  zoomClock.goal = stopTime(Math.min(LAST_STOP, Math.max(0, stop)));
  useZoomStore.setState({ playing: false });
}

/** A scroll or a pinch: seconds of zoom, in or out. */
export function zoomBy(seconds: number) {
  zoomClock.goal = clamp((zoomClock.goal ?? zoomClock.t) + seconds);
  if (useZoomStore.getState().playing) useZoomStore.setState({ playing: false });
}

export function toggleZoom() {
  const { playing } = useZoomStore.getState();
  if (useTerritoryStore.getState().reducedMotion) {
    // Play would be nineteen seconds of moving camera. Turn to the next still instead, and round again from the last.
    const at = stopAt(zoomClock.goal ?? zoomClock.t);
    return zoomTo(at >= LAST_STOP ? 0 : at + 1);
  }
  if (!playing && zoomClock.t >= ZOOM_SECONDS - 0.05) zoomClock.t = 0;
  zoomClock.goal = null;
  useZoomStore.setState({ playing: !playing });
}

/** Advance the clock by one frame. */
export function tickZoom(dt: number) {
  const { playing } = useZoomStore.getState();
  const c = zoomClock;
  if (c.goal !== null) {
    if (useTerritoryStore.getState().reducedMotion) c.t = c.goal;
    // Quick over a long way, gentle at the end.
    const left = c.goal - c.t;
    c.t += Math.sign(left) * Math.min(Math.abs(left), dt * Math.min(5.5, 0.35 + Math.abs(left) * 2.6));
    if (Math.abs(c.goal - c.t) < 1e-3) {
      c.t = c.goal;
      c.goal = null;
    }
  } else if (playing) {
    c.t = clamp(c.t + dt);
    if (c.t >= ZOOM_SECONDS) useZoomStore.setState({ playing: false });
  }
}

// Development-only handle for runtime inspection.
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __zoom?: unknown }).__zoom = { clock: zoomClock, store: useZoomStore, start: startZoom };
}
