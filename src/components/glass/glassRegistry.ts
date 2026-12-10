/**
 * Glass drawn by the 3D renderer.
 *
 * The page's glass controls stay ordinary DOM (text, focus, events, their tint
 * and rim), but the material behind them, the bent and frosted view of the
 * forest, is drawn into the WebGL canvas by <GlassLayer/>, directly from the
 * rendered frame. That works in every browser with WebGL, iPhone Safari
 * included, where the SVG backdrop filter in liquid.ts is Chromium-only.
 *
 * Elements register here with their material; the layer measures them every
 * frame and draws glass under each one.
 */

export type GlassShape = { x: number; y: number; w: number; h: number; r: number };

export interface GlassMaterial {
  /** Corner radius in CSS px (clamped to half the short side). */
  radius: number;
  /** Maximum refraction at the rim, in CSS px. */
  strength: number;
  /** Width of the curved rim, in CSS px. */
  bevel: number;
  /** How frosted the body is: roughly a CSS blur radius, in px. */
  frost: number;
  saturate: number;
  /** Colour split at the rim, 0 for none. */
  dispersion: number;
  /** Override the drawn shape, e.g. for an element mid-way through a clip animation. Null hides it. */
  shape?: (rect: DOMRect, el: HTMLElement) => GlassShape | null;
}

export interface GlassEntry extends GlassMaterial {
  el: HTMLElement;
}

export interface MeasuredGlass extends GlassShape {
  alpha: number;
  entry: GlassEntry;
}

const entries = new Set<GlassEntry>();

export function registerGlass(entry: GlassEntry) {
  entries.add(entry);
  return () => {
    entries.delete(entry);
  };
}

/**
 * The opacity the element is actually painted with, through its ancestors,
 * and the z-index of its outermost stacking ancestor, which decides whose
 * glass is on top where two overlap.
 */
function paintedOpacity(el: HTMLElement): { alpha: number; z: number } {
  let alpha = 1;
  let z = 0;
  for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (n === el && cs.visibility === "hidden") return { alpha: 0, z };
    alpha *= Number(cs.opacity);
    if (alpha < 0.004) return { alpha: 0, z };
    if (cs.zIndex !== "auto" && cs.position !== "static") z = Number(cs.zIndex) || 0;
  }
  return { alpha, z };
}

/**
 * Where every registered glass is on screen right now, in CSS px relative to
 * `origin` (the canvas). Reads layout, so call it once the frame's DOM writes
 * are done.
 */
export function measureGlass(origin: DOMRect): MeasuredGlass[] {
  const out: (MeasuredGlass & { z: number; order: number })[] = [];
  let order = 0;
  for (const entry of entries) {
    const el = entry.el;
    if (!el.isConnected) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    const shape = entry.shape ? entry.shape(rect, el) : { x: rect.left, y: rect.top, w: rect.width, h: rect.height, r: entry.radius };
    if (!shape || shape.w < 1 || shape.h < 1) continue;
    const { alpha, z } = paintedOpacity(el);
    if (alpha <= 0) continue;
    out.push({ x: shape.x - origin.left, y: shape.y - origin.top, w: shape.w, h: shape.h, r: Math.min(shape.r, shape.w / 2, shape.h / 2), alpha, entry, z, order: order++ });
  }
  // Drawn bottom to top: by stacking layer, then page order (later elements paint over earlier ones).
  out.sort((a, b) => a.z - b.z || (a.entry.el.compareDocumentPosition(b.entry.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1) || a.order - b.order);
  return out;
}

export function sameShapes(a: MeasuredGlass[], b: MeasuredGlass[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const p = a[i];
    const q = b[i];
    if (p.entry !== q.entry || Math.abs(p.x - q.x) > 0.05 || Math.abs(p.y - q.y) > 0.05 || Math.abs(p.w - q.w) > 0.05 || Math.abs(p.h - q.h) > 0.05 || Math.abs(p.r - q.r) > 0.05 || Math.abs(p.alpha - q.alpha) > 0.002) return false;
  }
  return true;
}

/* Whether the layer is running, so elements know to hand their glass to it. */

let ready = false;
const listeners = new Set<() => void>();

export function setGlassLayerReady(value: boolean) {
  if (ready === value) return;
  ready = value;
  listeners.forEach((l) => l());
}

export function subscribeGlassLayer(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function glassLayerReady() {
  return ready;
}
