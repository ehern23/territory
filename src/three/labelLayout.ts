export type LabelBox = { x: number; y: number; w: number; h: number };

/** Inputs are centres in CSS pixels. Bound displacement so an unplaceable
 * name never gets assigned to the neighbouring tree. */
export function placeName(anchor: LabelBox, width: number, height: number, taken: LabelBox[], priority: boolean): LabelBox | null {
  const { w, h } = anchor;
  const top = 68 + h / 2,
    bottom = height - (width < 768 ? 122 : 72) - h / 2;
  const left = 10 + w / 2,
    right = width - left;
  if (left > right || top > bottom || anchor.x < 0 || anchor.x > width || anchor.y < 0 || anchor.y > height) return null;
  const x = Math.max(left, Math.min(right, anchor.x));
  const y = Math.max(top, Math.min(bottom, anchor.y));
  const step = h + 8;
  const candidates = [0, -step, step, -2 * step, 2 * step];
  for (const dy of candidates) {
    const cy = y + dy;
    if (cy < top || cy > bottom || Math.hypot(x - anchor.x, cy - anchor.y) > (priority ? 138 : 98)) continue;
    if (taken.every((b) => Math.abs(b.x - x) >= (b.w + w) / 2 + 7 || Math.abs(b.y - cy) >= (b.h + h) / 2 + 6)) return { x, y: cy, w, h };
  }
  return null;
}
