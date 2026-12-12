"use client";

import { forwardRef, useImperativeHandle, useRef, type ButtonHTMLAttributes } from "react";
import { useLiquidGlass } from "../glass/Glass";

/** A round button of liquid glass, with nothing around it. */
export const GlassKey = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { big?: boolean }>(function GlassKey(
  { big = false, className = "", children, ...rest },
  outer,
) {
  const ref = useRef<HTMLButtonElement>(null);
  useImperativeHandle(outer, () => ref.current!);
  useLiquidGlass(ref, { radius: 999, strength: big ? 30 : 24, blur: 4, saturate: 1.5, bevel: big ? 14 : 11 });
  return (
    <button ref={ref} type="button" className={`glass glass-key ${big ? "glass-key--big" : ""} ${className}`} {...rest}>
      {children}
    </button>
  );
});
