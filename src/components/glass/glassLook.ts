/**
 * Which glass to wear: "clear" (the default), see-through with little blur
 * and tint, or "frosted", the heavier blur it replaced. `?glass=frosted` or
 * `?glass=clear` switches it and is remembered on this device, so a phone
 * keeps the look across reloads. The choice is a data attribute on <html> for the CSS, and
 * a factor on blur for the refraction filters and the renderer's glass.
 */

export type GlassLook = "frosted" | "clear";

const KEY = "territory.glass.v1";
/** How much of the frosted blur clear glass keeps. */
const CLEAR_BLUR = 0.3;

let look: GlassLook = "clear";
let started = false;

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  try {
    const asked = new URLSearchParams(window.location.search).get("glass");
    if (asked === "clear" || asked === "frosted") {
      look = asked;
      window.localStorage.setItem(KEY, asked);
    } else if (window.localStorage.getItem(KEY) === "frosted") {
      look = "frosted";
    }
  } catch {
    // Storage blocked: the link still applies for this visit.
  }
  document.documentElement.dataset.glass = look;
}

export function glassLook(): GlassLook {
  start();
  return look;
}

/** Multiply a blur amount for the current look. */
export function lookBlur(blur: number): number {
  return glassLook() === "clear" ? blur * CLEAR_BLUR : blur;
}
