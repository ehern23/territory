import * as THREE from "three";

/**
 * What the lens is focused on. A deal's fruit, seen close, is the one thing
 * in the scene that is looked at rather than looked across, so the wood
 * behind it goes soft (see world/Lens). From farther off everything is sharp.
 */
export const focus = {
  /** What is in focus, or null for a sharp picture. */
  on: null as THREE.Vector3 | null,
  /** Its own depth, metres: all of it stays sharp. */
  depth: 6,
};

const SHARP = 150;
const SOFT = 34;

/** Blur, 0 to 1, for a subject this far away. */
export function softness(distance: number) {
  const t = THREE.MathUtils.clamp((SHARP - distance) / (SHARP - SOFT), 0, 1);
  return t * t * (3 - 2 * t);
}
