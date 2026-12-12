/**
 * Where the sky pill goes. It shares the top row with the wordmark on the left
 * and the button capsule on the right, and both change width with the seller,
 * the account and the view, so its place is worked out from what is there
 * rather than from a list of screen widths.
 */

export interface SkySpace {
  /** The top bar, whose middle is the middle of the open view (an account's panel sits outside it). */
  bar: { left: number; right: number };
  /** Right edge of the wordmark (and account name). */
  markRight: number;
  /** Left edge of the button capsule. */
  capsuleLeft: number;
  /** Right edge of a panel the second row would run into, if there is one. */
  panelRight?: number;
  pillWidth: number;
  /** Half the width of the panel the pill opens into, which has to stay on screen. */
  halfPanel: number;
}

const GAP = 14;

/** The pill's centre in px, and whether it fits on the top row (0) or drops below it (1). */
export function placeSkyPill(s: SkySpace): { x: number; row: 0 | 1 } {
  const half = s.pillWidth / 2;
  const middle = (s.bar.left + s.bar.right) / 2;
  const edge = s.bar.left + s.halfPanel;

  const from = Math.max(s.markRight + GAP + half, edge);
  const to = s.capsuleLeft - GAP - half;
  // In the middle of the view when that is free; otherwise as near to it as the gap allows.
  if (from <= to) return { x: Math.round(Math.min(Math.max(middle, from), to)), row: 0 };

  const clear = s.panelRight === undefined ? edge : Math.max(edge, s.panelRight + GAP + half);
  return { x: Math.round(Math.max(middle, Math.min(clear, s.bar.right - s.halfPanel))), row: 1 };
}
