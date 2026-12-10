"use client";

import { useRef } from "react";
import { animate, motion, useAnimationFrame, useMotionValue, useReducedMotion, useSpring, useTransform, type AnimationPlaybackControls } from "motion/react";
import { CompanyLogo } from "../logo/CompanyLogo";

export interface PickerCompany {
  id: string;
  name: string;
  title?: string;
}

/** Degrees per millisecond of the idle spin: one turn in about nine seconds. */
const SPIN = 360 / 9000;
const FACE = { type: "spring", visualDuration: 0.45, bounce: 0.28 } as const;
const TILT = { stiffness: 260, damping: 22, mass: 0.6 };
const MAX_TILT = 22;

/**
 * Companies as logos floating over their names, each turning slowly like a
 * coin. Under the cursor a logo stops, swings round to face you and leans
 * toward the pointer; click (or Enter) to choose it.
 */
export function CompanyPicker({
  companies,
  activeId,
  onPick,
  size = 40,
}: {
  companies: PickerCompany[];
  activeId: string | null;
  onPick: (id: string) => void;
  size?: number;
}) {
  return (
    <div className="logo-picker" role="group" aria-label="Example sellers">
      {companies.map((c, i) => (
        <LogoCoin
          key={c.id}
          company={c}
          index={i}
          count={companies.length}
          size={size}
          active={c.id === activeId}
          onPick={() => onPick(c.id)}
        />
      ))}
    </div>
  );
}

function LogoCoin({
  company,
  index,
  count,
  size,
  active,
  onPick,
}: {
  company: PickerCompany;
  index: number;
  count: number;
  size: number;
  active: boolean;
  onPick: () => void;
}) {
  const reduce = useReducedMotion();
  // Staggered so the row never turns in step.
  const spin = useMotionValue(reduce ? 0 : (index / count) * 360 + 25);
  const held = useRef(false);
  const facing = useRef<AnimationPlaybackControls | null>(null);
  const tiltX = useSpring(0, TILT);
  const tiltY = useSpring(0, TILT);
  const rotateY = useTransform(() => spin.get() + tiltY.get());

  useAnimationFrame((_, delta) => {
    if (reduce || held.current) return;
    // A large delta means the tab was hidden; don't jump.
    spin.set((spin.get() + Math.min(delta, 50) * SPIN) % 360);
  });

  const hold = () => {
    if (held.current) return;
    held.current = true;
    facing.current?.stop();
    const a = spin.get();
    // Both faces carry the logo, so the nearest half turn faces you: it swings the short way round.
    facing.current = animate(spin, Math.round(a / 180) * 180, FACE);
  };
  const release = () => {
    held.current = false;
    facing.current?.stop();
    facing.current = null;
    tiltX.set(0);
    tiltY.set(0);
  };
  const lean = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    tiltY.set(Math.max(-1, Math.min(1, nx)) * MAX_TILT);
    tiltX.set(-Math.max(-1, Math.min(1, ny)) * MAX_TILT * 0.8);
  };

  return (
    <button
      type="button"
      className={`logo-coin ${active ? "is-active" : ""}`}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse" || e.pointerType === "pen") hold();
      }}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse" || e.pointerType === "pen") lean(e);
      }}
      onPointerLeave={release}
      onFocus={hold}
      onBlur={release}
      onClick={onPick}
      title={company.title}
      aria-label={`Sell for ${company.name}`}
      aria-pressed={active}
    >
      <span className="logo-coin__stage" style={{ animationDelay: `${-(index * 0.73) % 4}s` }}>
        <motion.span className="logo-coin__body" style={{ rotateY, rotateX: tiltX, width: size, height: size }}>
          <CompanyLogo name={company.name} size={size} className="logo-coin__face" />
          <CompanyLogo name={company.name} size={size} className="logo-coin__face logo-coin__face--back" />
        </motion.span>
      </span>
      <span className="logo-coin__shadow" style={{ animationDelay: `${-(index * 0.73) % 4}s` }} aria-hidden />
      <span className="logo-coin__name">{company.name}</span>
    </button>
  );
}
