"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { createGlassFilter, supportsRefraction, type GlassFilter, type GlassOptions } from "./liquid";
import { lookBlur } from "./glassLook";
import { glassLayerReady, registerGlass, subscribeGlassLayer, type GlassEntry, type GlassMaterial } from "./glassRegistry";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

let refractionCache: boolean | null = null;
export function useRefraction() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (refractionCache === null) refractionCache = supportsRefraction();
    setOk(refractionCache);
  }, []);
  return ok;
}

/**
 * Attach liquid-glass refraction to an element. The filter is created once
 * per element and then reshaped in place: changing the radius or strength
 * (a panel folding into a bubble) or the size (a lens gliding) never tears it
 * down mid-animation. Without Chromium support it is a no-op and the CSS
 * frosted fallback applies.
 */
export function useLiquidGlass(ref: RefObject<HTMLElement | null>, opts: GlassOptions & { enabled?: boolean; webgl?: WebGLGlass | false }) {
  const refraction = useRefraction();
  const layer = useSyncExternalStore(subscribeGlassLayer, glassLayerReady, () => false);
  const lessTransparency = useMediaQuery("(prefers-reduced-transparency: reduce)");
  // Hand the glass to the renderer when it is running; otherwise the SVG filter (Chromium) or CSS frost.
  // Every glass is drawn by the renderer when it can be, unless it opts out (the selection lens, which magnifies glass).
  const webgl = opts.webgl !== false && layer && !lessTransparency && opts.enabled !== false;
  const enabled = opts.enabled !== false && refraction && !webgl;
  const { radius, strength, saturate, bevel, magnify } = opts;
  const blur = opts.blur === undefined ? undefined : lookBlur(opts.blur);
  useWebGLGlass(ref, webgl, opts);
  const latest = useRef<GlassOptions>({ radius, strength, blur, saturate, bevel, magnify });
  latest.current = { radius, strength, blur, saturate, bevel, magnify };
  const filterRef = useRef<GlassFilter | null>(null);

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const filter = createGlassFilter(latest.current);
    filterRef.current = filter;
    const apply = () => {
      const r = el.getBoundingClientRect();
      // Layout size, not the transformed box: a scale animation should not rebuild the map.
      filter.update(el.offsetWidth || r.width, el.offsetHeight || r.height);
    };
    apply();
    el.style.setProperty("backdrop-filter", `url(#${filter.id})`);
    el.style.setProperty("-webkit-backdrop-filter", `url(#${filter.id})`);
    el.classList.add("lg-refract");
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      filter.dispose();
      filterRef.current = null;
      el.style.removeProperty("backdrop-filter");
      el.style.removeProperty("-webkit-backdrop-filter");
      el.classList.remove("lg-refract");
    };
  }, [ref, enabled]);

  useIsoLayoutEffect(() => {
    filterRef.current?.configure({ radius, strength, blur, saturate, bevel, magnify });
  }, [radius, strength, blur, saturate, bevel, magnify]);

  return enabled;
}

/** What the renderer's glass needs beyond the shared options (see glassRegistry.ts). */
export type WebGLGlass = true | Partial<Pick<GlassMaterial, "frost" | "dispersion" | "shape">>;

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Register an element with the glass layer while `on`, keeping its material current. */
function useWebGLGlass(ref: RefObject<HTMLElement | null>, on: boolean, opts: GlassOptions & { webgl?: WebGLGlass | false }) {
  const extra = opts.webgl === true || !opts.webgl ? {} : opts.webgl;
  const material: GlassMaterial = {
    radius: opts.radius,
    strength: opts.strength ?? 40,
    bevel: opts.bevel ?? Math.min(28, opts.radius * 1.4),
    frost: lookBlur(extra.frost ?? opts.blur ?? 6),
    saturate: opts.saturate ?? 1.4,
    dispersion: extra.dispersion ?? 0.06,
    shape: extra.shape,
  };
  const entry = useRef<GlassEntry | null>(null);
  useIsoLayoutEffect(() => {
    if (entry.current) Object.assign(entry.current, material);
  });
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const e: GlassEntry = { el, ...material };
    entry.current = e;
    const unregister = registerGlass(e);
    el.classList.add("lg-refract", "lg-webgl");
    return () => {
      unregister();
      entry.current = null;
      el.classList.remove("lg-refract", "lg-webgl");
    };
    // The material is kept current above; only (re)register when the element or mode changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, on]);
}

/**
 * Pointer-following glare: sets --gx/--gy on the glass surface under the
 * cursor. Mouse and pen only, written at most once a frame. A finger
 * dragging across the map would otherwise repaint every panel it crosses,
 * and there is no cursor on a phone for the glare to follow.
 */
export function useGlassGlare() {
  useEffect(() => {
    let last: HTMLElement | null = null;
    let frame = 0;
    let event: PointerEvent | null = null;
    const paint = () => {
      frame = 0;
      const e = event;
      if (!e) return;
      const el = (e.target as HTMLElement | null)?.closest?.<HTMLElement>(".glass") ?? null;
      if (last && last !== el) last.style.setProperty("--glare", "0");
      last = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--gx", `${Math.round(e.clientX - r.left)}px`);
      el.style.setProperty("--gy", `${Math.round(e.clientY - r.top)}px`);
      el.style.setProperty("--glare", "1");
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      event = e;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const leave = () => {
      event = null;
      last?.style.setProperty("--glare", "0");
      last = null;
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
    };
  }, []);
}

/** Convenience: a ref already wired to liquid glass. */
export function useGlassRef<T extends HTMLElement>(opts: Parameters<typeof useLiquidGlass>[1]) {
  const ref = useRef<T>(null);
  useLiquidGlass(ref, opts);
  return ref;
}
