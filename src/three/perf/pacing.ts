/**
 * In the high resolution tier, prefer a small reduction in internal resolution
 * to holding the forest at ~44 fps. Preserve the original floor for thinning
 * foliage. The UI is always rendered at native resolution.
 */
export function frameBounds(dpr: number, touch: boolean, refresh: number): [number, number] {
  if (refresh > 100) return [60, 100];
  return [!touch && dpr > 1.3 ? 54 : 40, 60];
}

/** A refresh-independent check against an explicit 60 fps reference. */
export function framePacing(sorted: number[]) {
  const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1] ?? 0;
  const stalls = sorted.filter((v) => v > 50).length;
  const late = sorted.filter((v) => v > 1000 / 60 + 1).length;
  return { p95, stalls, late };
}
