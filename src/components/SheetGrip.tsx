"use client";

import { useRef } from "react";

/** How far a finger travels before it counts as a swipe, px. */
const SWIPE = 24;

/** The bar at the top of a phone sheet. Tap it, or swipe it up or down. */
export function SheetGrip({ open, onChange, label }: { open: boolean; onChange: (open: boolean) => void; label: string }) {
  const from = useRef<number | null>(null);
  const swiped = useRef(false);
  return (
    <button
      type="button"
      className="sheet-grip"
      aria-expanded={open}
      aria-label={`${open ? "Collapse" : "Expand"} ${label}`}
      onPointerDown={(e) => {
        from.current = e.clientY;
        swiped.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={(e) => {
        const moved = from.current === null ? 0 : e.clientY - from.current;
        from.current = null;
        if (Math.abs(moved) < SWIPE) return;
        swiped.current = true;
        onChange(moved < 0);
      }}
      onPointerCancel={() => {
        from.current = null;
      }}
      onClick={() => {
        // The swipe has already said which way.
        if (!swiped.current) onChange(!open);
        swiped.current = false;
      }}
    >
      <span aria-hidden />
    </button>
  );
}
