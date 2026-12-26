"use client";

import { requestDemoReset } from "@/store/sellerHistory";
import { useEffect, useRef, type ReactNode } from "react";
import { motion } from "motion/react";
import { useLiquidGlass } from "./glass/Glass";
import { useConnectionsUi } from "./Connections";
import { MOVIE_SECONDS, applyDemoStep } from "./demo/script";
import { useUiStore } from "@/store/useUiStore";
import { replayOpening } from "@/store/useGenesisStore";
import { ZOOM_SECONDS } from "@/domain/zoom";
import { zoomHere } from "@/store/zoomHere";
import { GENESIS_SECONDS } from "@/three/genesis/timeline";

/** "80 sec": how long the film asks of the viewer, rounded to five seconds. */
const tourLength = `${Math.round(MOVIE_SECONDS / 5) * 5} sec`;

/** The gear in the top bar. The menu itself is drawn beside the capsule (see SettingsMenu). */
export function SettingsButton({ open, onToggle, className = "" }: { open: boolean; onToggle: () => void; className?: string }) {
  return (
    <button
      type="button"
      data-lens
      data-settings-button
      className={`btn btn-sm btn-pill btn-ghost !text-paper !px-2.5 ${className}`}
      onClick={onToggle}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label="More: tour, connections, help and reset"
      title="More"
    >
      <motion.svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        animate={{ rotate: open ? 60 : 0 }}
        transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      >
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
      </motion.svg>
    </button>
  );
}

interface Item {
  id: string;
  label: string;
  meta?: string;
  icon: ReactNode;
  run: () => void;
}

const stroke = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

/**
 * Everything the top bar used to spell out, folded under one gear: the tour,
 * the opening again, how to read the forest, connections and a reset. Arrow
 * keys move through it; Esc, a click outside or a choice closes it.
 */
export function SettingsMenu({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLiquidGlass(ref, { radius: 20, strength: 40, blur: 8, saturate: 1.5 });

  const items: Item[] = [
    {
      id: "tour",
      label: "Guided tour",
      meta: tourLength,
      icon: (
        <svg {...stroke}>
          <path d="M8 5.5v13l10-6.5z" fill="currentColor" fillOpacity={0.9} />
        </svg>
      ),
      run: () => applyDemoStep(0),
    },
    {
      id: "zoom",
      label: "Zoom into a deal",
      meta: `${Math.round(ZOOM_SECONDS)} sec`,
      icon: (
        <svg {...stroke}>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5L20.5 20.5M10.5 8v5M8 10.5h5" />
        </svg>
      ),
      run: zoomHere,
    },
    {
      id: "opening",
      label: "Watch the opening again",
      meta: `${GENESIS_SECONDS} sec`,
      icon: (
        <svg {...stroke}>
          <path d="M3 19.5l6-9 4 5.5 2.5-3.5 5.5 7z" />
          <circle cx="17" cy="6.5" r="2" />
        </svg>
      ),
      run: replayOpening,
    },
    {
      id: "legend",
      label: "How to read the forest",
      icon: (
        <svg {...stroke}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.6-2.4 2.2-2.4 3.6M12 17h.01" />
        </svg>
      ),
      run: () => useUiStore.getState().setLegend(true),
    },
    {
      id: "learning",
      label: "What I’ve learned",
      icon: (
        <svg {...stroke}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.5" />
        </svg>
      ),
      run: () => useUiStore.getState().setLearning(true),
    },
    {
      id: "connect",
      label: "Connect my tools",
      icon: (
        <svg {...stroke}>
          <path d="M9 7V3.5M15 7V3.5M7 7h10v4a5 5 0 0 1-10 0zM12 16v4.5" />
        </svg>
      ),
      run: () => useConnectionsUi.getState().setOpen(true),
    },
    {
      id: "reset",
      label: "Reset the demo data",
      icon: (
        <svg {...stroke}>
          <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
        </svg>
      ),
      run: requestDemoReset,
    },
  ];

  // Opened from the keyboard, the first item takes focus; Esc and outside clicks close; arrows move.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (document.activeElement?.hasAttribute("data-settings-button") && document.activeElement.matches(":focus-visible")) {
      el.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        document.querySelector<HTMLButtonElement>("[data-settings-button]")?.focus();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const all = [...el.querySelectorAll<HTMLButtonElement>("[role=menuitem]")];
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === "ArrowDown" ? (at + 1) % all.length : (at <= 0 ? all.length : at) - 1;
      all[next]?.focus();
      e.preventDefault();
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t && !el.contains(t) && !t.closest("[data-settings-button]")) onClose();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, [onClose]);

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.98 }}
      transition={{ duration: 0.18 }}
      className="glass glass-strong settings-menu absolute right-0 top-[calc(100%+10px)] w-[min(268px,calc(100vw-24px))] p-1.5 flex flex-col origin-top-right"
      data-over="sky"
      role="menu"
      aria-label="More"
    >
      {items.map((item, i) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          data-item={item.id}
          className={`settings-item ${item.id === "legend" || item.id === "reset" ? "settings-item--after-rule" : ""}`}
          onClick={() => {
            onClose();
            item.run();
          }}
        >
          <span className="settings-item__icon">{item.icon}</span>
          <span className="settings-item__label">{item.label}</span>
          {item.meta && <span className="settings-item__meta">{item.meta}</span>}
        </button>
      ))}
    </motion.div>
  );
}
