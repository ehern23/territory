"use client";

import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";

/**
 * A number that counts to its new value when it changes, so a moved deal or
 * a healthier account reads as change rather than a swapped digit. The first
 * render shows the value as is; reduced motion swaps it instantly.
 */
export function CountUp({
  value,
  format = (n) => String(Math.round(n)),
  className,
  style,
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const reduce = useReducedMotion();
  const fmt = useRef(format);
  fmt.current = format;

  useEffect(() => {
    const el = ref.current;
    const from = shown.current;
    if (!el || from === value) return;
    if (reduce) {
      shown.current = value;
      el.textContent = fmt.current(value);
      return;
    }
    el.dataset.counting = value > from ? "up" : "down";
    const controls = animate(from, value, {
      duration: Math.min(1.1, 0.45 + Math.abs(value - from) / Math.max(1, Math.abs(from)) * 0.8),
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (n) => {
        shown.current = n;
        el.textContent = fmt.current(n);
      },
      onComplete: () => {
        shown.current = value;
        el.textContent = fmt.current(value);
        delete el.dataset.counting;
      },
    });
    return () => controls.stop();
  }, [value, reduce]);

  return (
    <span ref={ref} className={className} style={style}>
      {format(shown.current === value ? value : shown.current)}
    </span>
  );
}
