"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LensGroup } from "./glass/Lens";
import { FaunaIcon } from "./FaunaIcon";
import { FAUNA, FAUNA_ORDER, abundanceLabel, useWildlifeStore, type FaunaId } from "@/store/useWildlifeStore";

/** On touch screens the slider stays this long after the last touch. */
const TOUCH_LINGER_MS = 4000;

/**
 * The wildlife eras as icons. The chosen one carries a small slider for how
 * much life the forest holds, from none to abundant; it shows only while the
 * pointer is on the chosen icon (or, on touch, for a moment after tapping it).
 */
export function WildlifePicker() {
  const fauna = useWildlifeStore((s) => s.fauna);
  const setFauna = useWildlifeStore((s) => s.setFauna);
  const abundance = useWildlifeStore((s) => s.abundance);
  const label = abundanceLabel(abundance);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <span className="eyebrow">Wildlife</span>
        <span className="text-[11px] text-paper-40">
          {FAUNA[fauna].name}
          {label !== "Natural" && <> · {label}</>}
        </span>
      </div>
      <LensGroup className="grid grid-cols-3 gap-1.5 items-start" role="radiogroup" aria-label="Wildlife" radius={14}>
        {FAUNA_ORDER.map((id) => (
          <FaunaCell key={id} id={id} active={fauna === id} onChoose={() => setFauna(id)} />
        ))}
      </LensGroup>
    </div>
  );
}

function FaunaCell({ id, active, onChoose }: { id: FaunaId; active: boolean; onChoose: () => void }) {
  const f = FAUNA[id];
  const abundance = useWildlifeStore((s) => s.abundance);
  const setAbundance = useWildlifeStore((s) => s.setAbundance);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [touched, setTouched] = useState(false);
  const linger = useRef<ReturnType<typeof setTimeout> | null>(null);

  const touchAgain = () => {
    setTouched(true);
    if (linger.current) clearTimeout(linger.current);
    linger.current = setTimeout(() => setTouched(false), TOUCH_LINGER_MS);
  };
  useEffect(() => () => {
    if (linger.current) clearTimeout(linger.current);
  }, []);
  // Another era chosen: this one's slider goes.
  useEffect(() => {
    if (!active) setTouched(false);
  }, [active]);

  const open = active && (hover || focus || touched);
  const pct = Math.round(abundance * 100);

  return (
    <div
      data-lens
      className={`fauna-cell ${open ? "has-slider" : ""}`}
      onPointerEnter={(e) => e.pointerType !== "touch" && setHover(true)}
      onPointerLeave={(e) => {
        if (e.pointerType === "touch") return;
        // The pointer leaving always closes it, even if dragging the slider left focus behind.
        setHover(false);
        setFocus(false);
      }}
      onPointerDown={(e) => e.pointerType === "touch" && touchAgain()}
      // Keyboard focus only: a mouse click leaves focus behind, and the slider should go with the pointer.
      onFocus={(e) => setFocus(e.target.matches(":focus-visible"))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false);
      }}
    >
      <button
        type="button"
        role="radio"
        aria-checked={active}
        aria-label={f.name}
        title={`${f.name}: ${f.tagline}`}
        className={`fauna-btn ${active ? "is-active" : ""}`}
        onClick={onChoose}
      >
        <FaunaIcon fauna={id} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            key="slider"
            className="fauna-slider"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ type: "spring", visualDuration: 0.28, bounce: 0.2 }}
          >
            <input
              type="range"
              className="mini-range"
              min={0}
              max={1}
              step={0.1}
              value={abundance}
              onChange={(e) => setAbundance(Number(e.target.value))}
              onPointerDown={(e) => e.pointerType === "touch" && touchAgain()}
              aria-label={`How much ${f.name.toLowerCase()} wildlife`}
              aria-valuetext={abundanceLabel(abundance)}
              style={{ "--fill": `${pct}%` } as React.CSSProperties}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
