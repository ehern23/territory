"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useGuided } from "@/store/useGuideStore";
import { useSkyStore } from "@/store/useSkyStore";
import { WEATHER_KINDS, WEATHER_LABEL, type WeatherKind } from "@/three/sky/weather";
import { BIOMES, BIOME_ORDER } from "@/three/biomes/biomes";
import { HabitatIcon } from "./HabitatIcon";
import { tidal } from "@/three/biomes/level";
import { SeasonControl } from "./SeasonControl";
import { useBiomeStore } from "@/store/useBiomeStore";
import { useUiStore } from "@/store/useUiStore";
import { AURORA_MODES, useWildlifeStore } from "@/store/useWildlifeStore";
import { useLiquidGlass } from "./glass/Glass";
import { LensGroup } from "./glass/Lens";
import { WildlifePicker } from "./WildlifePicker";
import { placeSkyPill } from "./skyPlace";

/**
 * The sky over the territory. A sun or moon sits beside the time.
 * Opening the clock lets sellers scrub through the day, run it as a
 * time-lapse, return to their own clock, or pin the weather.
 */

/** Opening overshoots a touch, like a droplet settling; closing is quicker and doesn't. */
const PANEL_OPEN = { type: "spring" as const, visualDuration: 0.42, bounce: 0.2 };
const PANEL_CLOSE = { type: "spring" as const, visualDuration: 0.26, bounce: 0 };
const PANEL_GAP = 8;

/**
 * The panel's glass, drawn by the renderer, follows the same pill-to-panel
 * clip as the panel (see .sky-panel in globals.css).
 */
function panelGlassShape(r: DOMRect, el: HTMLElement) {
  if (el.hasAttribute("data-grown")) return { x: r.left, y: r.top, w: r.width, h: r.height, r: 22 };
  const g = parseFloat(el.style.getPropertyValue("--g") || "1");
  const pw = parseFloat(el.style.getPropertyValue("--pill-w")) || 140;
  const ph = parseFloat(el.style.getPropertyValue("--pill-h")) || 36;
  const side = ((r.width - pw) / 2) * (1 - g);
  const bottom = (r.height - ph) * (1 - g);
  return { x: r.left + side, y: r.top, w: r.width - side * 2, h: r.height - bottom, r: (ph / 2) * (1 - g) + 22 * g };
}

function formatTime(hours: number) {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${suffix}`;
}

export function SkyIcon({ weather, night, size = 16 }: { weather: WeatherKind; night: boolean; size?: number }) {
  const s = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  const cloud = <path d="M7 18h10a4 4 0 0 0 .4-7.98A5.5 5.5 0 0 0 6.7 11.2 3.4 3.4 0 0 0 7 18z" />;
  if (weather === "storm")
    return (
      <svg {...s} aria-hidden>
        {cloud}
        <path d="M12.5 13.5 10.5 17h3l-2 3.5" />
      </svg>
    );
  if (weather === "rain")
    return (
      <svg {...s} aria-hidden>
        <path d="M7 15h10a4 4 0 0 0 .4-7.98A5.5 5.5 0 0 0 6.7 8.2 3.4 3.4 0 0 0 7 15z" />
        <path d="M9 18l-1 2.5M13 18l-1 2.5M17 18l-1 2.5" />
      </svg>
    );
  if (weather === "overcast" || weather === "cloudy")
    return (
      <svg {...s} aria-hidden>
        {cloud}
      </svg>
    );
  if (weather === "mist")
    return (
      <svg {...s} aria-hidden>
        <path d="M4 9h12M6 13h14M4 17h11" />
      </svg>
    );
  if (night)
    return (
      <svg {...s} aria-hidden>
        <path d="M20 14.5A8 8 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z" />
      </svg>
    );
  return (
    <svg {...s} aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
      {weather === "fair" && <path d="M13 19h6a2.6 2.6 0 0 0 .2-5.2" opacity="0.6" />}
    </svg>
  );
}

// The track shows the colour of the sky through the day.
const DAY_GRADIENT =
  "linear-gradient(90deg, #0b1430 0%, #13204a 18%, #6b5a8a 24%, #f09a6a 27%, #8fb6dc 34%, #5c94d6 50%, #8fb6dc 66%, #f2a060 72%, #7a4f78 76%, #13204a 82%, #0b1430 100%)";

/** Half the opened panel: 340px, as in its width below. */
const HALF_PANEL = 170;
/** The territory panel's right edge: 16px in, 340px wide. Reserved even when folded, so the pill doesn't jump as it opens. */
const FOREST_PANEL_RIGHT = 356;

/** Keep the pill clear of the wordmark and the buttons, whatever they hold. Phones have a row of their own for it. */
function usePlacement(pill: React.RefObject<HTMLElement | null>, on: boolean, mode: string) {
  const [place, setPlace] = useState<{ x: number; row: 0 | 1 } | null>(null);
  useLayoutEffect(() => {
    if (!on) return;
    const bar = document.querySelector<HTMLElement>("[data-topbar]");
    const mark = bar?.querySelector<HTMLElement>("[data-topbar-mark]");
    const capsule = bar?.querySelector<HTMLElement>("[data-topbar-capsule]");
    if (!bar || !mark || !capsule) return;
    const measure = () => {
      if (!pill.current) return;
      const b = bar.getBoundingClientRect();
      const next = placeSkyPill({
        bar: b,
        markRight: mark.getBoundingClientRect().right,
        capsuleLeft: capsule.getBoundingClientRect().left,
        panelRight: mode === "forest" ? FOREST_PANEL_RIGHT : undefined,
        pillWidth: pill.current.offsetWidth,
        halfPanel: HALF_PANEL,
      });
      setPlace((was) => (was?.x === next.x && was.row === next.row ? was : next));
    };
    measure();
    const seen = new ResizeObserver(measure);
    for (const el of [bar, mark, capsule, pill.current]) if (el) seen.observe(el);
    return () => seen.disconnect();
  }, [pill, on, mode]);
  return on ? place : null;
}

export function SkyControl() {
  const introDone = useTerritoryStore((s) => s.introDone);
  const isCompact = useTerritoryStore((s) => s.isCompact);
  const demoActive = useGuided();
  const mode = useTerritoryStore((s) => s.mode);
  const onboarding = useTerritoryStore((s) => s.onboardingOpen);
  const readout = useSkyStore((s) => s.readout);
  const timeMode = useSkyStore((s) => s.timeMode);
  const weatherMode = useSkyStore((s) => s.weatherMode);
  const setManualHours = useSkyStore((s) => s.setManualHours);
  const setTimeMode = useSkyStore((s) => s.setTimeMode);
  const setWeatherMode = useSkyStore((s) => s.setWeatherMode);
  const biome = useBiomeStore((s) => s.biome);
  const perf = useUiStore((s) => s.perf);
  const setPerf = useUiStore((s) => s.setPerf);
  const setBiome = useBiomeStore((s) => s.setBiome);
  const aurora = useWildlifeStore((s) => s.aurora);
  const setAurora = useWildlifeStore((s) => s.setAurora);
  const [open, setOpen] = useState(false);
  // The panel keeps its refraction through the closing animation, not just while open.
  const [panelLive, setPanelLive] = useState(false);
  const [pillSize, setPillSize] = useState({ w: 140, h: 36 });
  const reduce = useReducedMotion();
  const pillRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const visible = introDone && !demoActive && !(isCompact && onboarding);
  useLiquidGlass(pillRef, {
    radius: 999,
    strength: 22,
    blur: 6,
    saturate: 1.6,
    bevel: 12,
    enabled: visible,
    webgl: { frost: 4 },
  });
  useLiquidGlass(panelRef, {
    radius: 22,
    strength: 48,
    blur: 9,
    saturate: 1.5,
    enabled: visible && (open || panelLive),
    webgl: { frost: 16, shape: panelGlassShape },
  });

  // Only refs and state setters inside, so it is stable.
  const show = useCallback((next: boolean) => {
    const pill = pillRef.current;
    if (pill) setPillSize({ w: pill.offsetWidth, h: pill.offsetHeight });
    if (next) {
      setPanelLive(true);
      // A phone has room for one card at a time.
      if (useTerritoryStore.getState().isCompact) useUiStore.getState().setLegend(false);
    }
    // Put the clip back before folding. Set on the node directly: once it starts leaving, React no longer renders it.
    else panelRef.current?.removeAttribute("data-grown");
    setOpen(next);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && show(false);
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !pillRef.current?.contains(t)) show(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, show]);

  // The command bar opens by key, so no click outside has folded this panel yet.
  const command = useUiStore((s) => s.command);
  useEffect(() => {
    if (command) show(false);
  }, [command, show]);

  const place = usePlacement(pillRef, visible && !isCompact, mode);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="sky-control"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
          className={`absolute left-1/2 -translate-x-1/2 z-40 ${isCompact ? "top-[calc(max(14px,env(safe-area-inset-top))+48px)]" : "sky-control-top"}`}
          data-under={isCompact || place?.row === 1 ? "sky" : undefined}
          data-row={place?.row}
          style={place ? { left: place.x } : undefined}
        >
          <div className="flex flex-col items-center">
            <button
              ref={pillRef}
              type="button"
              className="glass glass-pill flex items-center gap-2 h-9 px-3.5 text-[12.5px] text-paper"
              onClick={() => show(!open)}
              aria-expanded={open}
              aria-label={`${formatTime(readout.hours)}. Change time and weather`}
            >
              <span className="text-paper-80">
                <SkyIcon weather="clear" night={readout.night} />
              </span>
              <span className="num font-medium">{formatTime(readout.hours)}</span>
            </button>

            <AnimatePresence onExitComplete={() => setPanelLive(false)}>
              {open && (
                <motion.div
                  ref={panelRef}
                  key="sky-panel"
                  // Starts as a copy of the pill, sitting on it, and pours down into the panel.
                  initial={reduce ? false : { "--g": 0, y: -(pillSize.h + PANEL_GAP) }}
                  animate={{ "--g": 1, y: 0 }}
                  exit={
                    reduce
                      ? { opacity: 0, transition: { duration: 0 } }
                      : { "--g": 0, y: -(pillSize.h + PANEL_GAP), transition: PANEL_CLOSE }
                  }
                  transition={reduce ? { duration: 0 } : PANEL_OPEN}
                  onAnimationComplete={() => open && panelRef.current?.setAttribute("data-grown", "")}
                  data-grown={reduce ? "" : undefined}
                  style={{ "--pill-w": `${pillSize.w}px`, "--pill-h": `${pillSize.h}px` } as React.CSSProperties}
                  className="glass glass-strong sky-panel mt-2 p-4 w-[min(340px,calc(100vw-24px))] max-h-[calc(100dvh-140px)] overflow-y-auto overscroll-contain"
                  data-over="foot"
                  role="dialog"
                  aria-label="Time, weather, forest and wildlife"
                >
                  {/* The contents fade on their own layer: fading the glass itself would flatten it. */}
                  <motion.div
                    className="flex flex-col gap-4"
                    initial={reduce ? false : { opacity: 0 }}
                    animate={{
                      opacity: 1,
                      transition: { duration: 0.22, delay: reduce ? 0 : 0.08, ease: [0.2, 0.8, 0.2, 1] },
                    }}
                    exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.1 } }}
                  >
                    <div className="flex flex-col gap-2">
                      <div className="flex items-baseline justify-between">
                        <span className="eyebrow">Time of day</span>
                        <span className="text-[11px] text-paper-40">
                          {timeMode === "live"
                            ? "Your local time"
                            : timeMode === "timelapse"
                              ? "Time-lapse"
                              : "Scrubbing"}
                        </span>
                      </div>
                      <div className="relative h-8 flex items-center">
                        <div
                          className="absolute inset-x-0 h-2 rounded-full"
                          style={{ background: DAY_GRADIENT }}
                          aria-hidden
                        />
                        <input
                          type="range"
                          min={0}
                          max={24}
                          step={0.05}
                          value={readout.hours}
                          onChange={(e) => setManualHours(Number(e.target.value))}
                          className="sky-range relative w-full"
                          aria-label="Hour of day"
                          aria-valuetext={formatTime(readout.hours)}
                        />
                      </div>
                      <div className="flex justify-between text-[10.5px] text-paper-40 num -mt-1">
                        <span>12a</span>
                        <span>6a</span>
                        <span>12p</span>
                        <span>6p</span>
                        <span>12a</span>
                      </div>
                      <LensGroup className="flex gap-1.5" role="radiogroup" aria-label="Clock">
                        {(
                          [
                            ["live", "My time"],
                            ["timelapse", "Time-lapse"],
                          ] as const
                        ).map(([m, label]) => (
                          <button
                            key={m}
                            type="button"
                            role="radio"
                            aria-checked={timeMode === m}
                            data-lens
                            className={`chip ${timeMode === m ? "is-active" : ""}`}
                            onClick={() => setTimeMode(m)}
                          >
                            {label}
                          </button>
                        ))}
                      </LensGroup>
                    </div>

                    <div className="flex flex-col gap-2">
                      <div className="flex justify-between items-center">
                        <span className="eyebrow">Biome</span>
                        <span className="text-[11.5px] text-paper-80">{BIOMES[biome].name}</span>
                      </div>
                      <LensGroup className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Biome" radius={14}>
                        {BIOME_ORDER.map((id) => (
                          <button
                            key={id}
                            type="button"
                            className={"biome-card " + (biome === id ? "is-active" : "")}
                            data-lens
                            role="radio"
                            aria-label={BIOMES[id].name}
                            aria-checked={biome === id}
                            title={BIOMES[id].name}
                            onClick={() => setBiome(id)}
                          >
                            <HabitatIcon id={id} />
                          </button>
                        ))}
                      </LensGroup>
                    </div>
                    {(biome === "mountain" || biome === "redwood") && <SeasonControl />}
                    <WildlifePicker />

                    {biome !== "kelp" && (
                      <div className="flex flex-col gap-2">
                        <span className="eyebrow">Weather</span>
                        <LensGroup className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Weather">
                          {(["auto", ...WEATHER_KINDS] as const).map((w) => (
                            <button
                              key={w}
                              type="button"
                              role="radio"
                              aria-checked={weatherMode === w}
                              data-lens
                              className={`chip ${weatherMode === w ? "is-active" : ""}`}
                              onClick={() => setWeatherMode(w)}
                            >
                              {w !== "auto" && <SkyIcon weather={w} night={false} size={13} />}
                              {w === "auto" ? "Forecast" : WEATHER_LABEL[w]}
                            </button>
                          ))}
                        </LensGroup>
                      </div>
                    )}

                    {!tidal(biome) && (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-baseline justify-between">
                          <span className="eyebrow">Northern lights</span>
                          <span className="text-[11px] text-paper-40">
                            {aurora === "rare"
                              ? "About 1 clear night in 6"
                              : aurora === "always"
                                ? "Clear nights"
                                : "Hidden"}
                          </span>
                        </div>
                        <LensGroup className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Northern lights">
                          {AURORA_MODES.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              role="radio"
                              aria-checked={aurora === m.id}
                              data-lens
                              className={`chip ${aurora === m.id ? "is-active" : ""}`}
                              onClick={() => setAurora(m.id)}
                            >
                              {m.label}
                            </button>
                          ))}
                        </LensGroup>
                      </div>
                    )}

                    <label className="flex items-center justify-between gap-3 pt-3 border-t border-white/10 text-[11.5px] text-paper-60 cursor-pointer">
                      <span>
                        Performance stats {!isCompact && <span className="text-paper-40">· ` key</span>}
                      </span>
                      <input
                        type="checkbox"
                        className="perf-switch"
                        checked={perf}
                        onChange={(e) => setPerf(e.target.checked)}
                      />
                    </label>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
