"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LAST_STOP, ZOOM_STOPS, scaleBar, stopAt, stopTime, zoomCaption } from "@/domain/zoom";
import { useAccountViews } from "@/store/selectors";
import { zoomHere } from "@/store/zoomHere";
import { guided } from "@/store/useGuideStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { closeZoom, openZoomDeal, toggleZoom, useZoomStore, zoomBy, zoomClock, zoomTo } from "@/store/useZoomStore";
import { GlassKey } from "../guide/GlassKey";
import { GUIDE_EASE, unbroken } from "../guide/motion";

/**
 * The unbroken zoom's screen: what this stop is, a bar that shows how much
 * smaller the picture has become, and the controls. It plays by itself; a
 * scroll or a pinch takes it in or out by hand, Space plays and pauses, the
 * arrows step between stops and Esc leaves.
 */
export function Zoom() {
  const active = useZoomStore((s) => s.plan !== null);
  useZoomLinks();
  return <AnimatePresence>{active && <ZoomScreen key="zoom" />}</AnimatePresence>;
}

/** Z opens the zoom from anywhere, and a `?zoom` link opens on it once the forest is ready. */
function useZoomLinks() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target;
      if (el instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || e.key.toLowerCase() !== "z") return;
      if (useTerritoryStore.getState().introDone) zoomHere();
    };
    window.addEventListener("keydown", onKey);
    let wait = 0;
    if (new URLSearchParams(window.location.search).has("zoom"))
      wait = window.setInterval(() => {
        if (useTerritoryStore.getState().introDone && !guided() && zoomHere()) window.clearInterval(wait);
      }, 400);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearInterval(wait);
    };
  }, []);
}

function ZoomScreen() {
  const views = useAccountViews();
  const plan = useZoomStore((s) => s.plan);
  const playing = useZoomStore((s) => s.playing);
  const reduce = useTerritoryStore((s) => s.reducedMotion);
  const [stop, setStop] = useState(0);
  const play = useRef<HTMLButtonElement>(null);
  const fills = useRef<(HTMLSpanElement | null)[]>([]);
  const bar = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  // The clock moves every frame, so what follows it is written straight to the page.
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      setStop(stopAt(zoomClock.t));
      fills.current.forEach((el, i) => {
        if (el) el.style.transform = `scaleX(${Math.min(1, Math.max(0, (zoomClock.t - stopTime(i)) / (stopTime(i + 1) - stopTime(i))))})`;
      });
      const scale = scaleBar(zoomClock.metresPerPixel);
      if (bar.current) bar.current.style.width = `${scale.px.toFixed(1)}px`;
      if (label.current && label.current.textContent !== scale.label) label.current.textContent = scale.label;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    play.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const onButton = e.target instanceof HTMLElement && e.target.tagName === "BUTTON";
      const at = stopAt(zoomClock.goal ?? zoomClock.t);
      if (e.key === " " && !onButton) toggleZoom();
      else if (e.key === "ArrowRight") zoomTo(at + 1);
      else if (e.key === "ArrowLeft") zoomTo(at - 1);
      else if (e.key === "Escape") closeZoom();
      else return;
      e.preventDefault();
    };
    // Scrolling forward goes in, as on a map; a trackpad pinch arrives as a scroll with ctrl held, in finer steps.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const lines = e.deltaMode === 1 ? 16 : 1;
      zoomBy(Math.max(-1.6, Math.min(1.6, -e.deltaY * lines * (e.ctrlKey ? 0.05 : 0.008))));
    };
    let spread = 0;
    const between = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const onTouch = (e: TouchEvent) => {
      if (e.touches.length !== 2) {
        spread = 0;
        return;
      }
      e.preventDefault();
      const now = between(e);
      if (spread > 0) zoomBy(Math.log2(now / spread) * 4);
      spread = now;
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("touchmove", onTouch, { passive: false });
    window.addEventListener("touchend", onTouch, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("touchend", onTouch);
    };
  }, []);

  const caption = plan && zoomCaption(stop, plan, views);
  // The deal can go while it is being looked at (a reset, another seller): there is nothing left to show.
  const gone = plan !== null && zoomCaption(LAST_STOP, plan, views) === null;
  useEffect(() => {
    if (gone) closeZoom();
  }, [gone]);

  return (
    <motion.div
      className="absolute inset-0 z-40 pointer-events-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduce ? 0.01 : 0.6 }}
      data-zoom-stop={stop}
      data-zoom-state={playing ? "playing" : "paused"}
    >
      <div className="movie-shade" aria-hidden />
      <div className="zoom-scale" aria-hidden>
        <span ref={label} className="num" />
        <div ref={bar} className="zoom-scale__bar" />
      </div>
      <section role="region" aria-label="Zoom into a deal" className="movie-words">
        <div aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            {caption && (
              <motion.div
                key={stop}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14, filter: "blur(8px)" }}
                animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, filter: "blur(6px)" }}
                transition={{ duration: reduce ? 0.15 : 0.45, ease: GUIDE_EASE }}
              >
                <h2 className="movie-line display">{unbroken(caption.line)}</h2>
                <p className="movie-sub">{caption.sub}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {stop === LAST_STOP && (
          <div className="zoom-open">
            <button type="button" className="btn btn-primary" onClick={openZoomDeal}>
              Open this deal
            </button>
          </div>
        )}
      </section>
      <div className="movie-controls" data-awake>
        <GlassKey big ref={play} onClick={toggleZoom} aria-label={reduce ? (stop === LAST_STOP ? "Back to the first stop" : "Next stop") : playing ? "Pause" : "Play"} aria-pressed={reduce ? undefined : !playing}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden>
            <path d={reduce ? "M7 5.5v13l8.5-6.5zM16 5.5h2.4v13H16z" : playing ? "M8 5.5h2.6v13H8zM13.4 5.5H16v13h-2.6z" : "M8 5.2v13.6L18.6 12z"} />
          </svg>
        </GlassKey>
        <ol className="movie-track zoom-track" aria-label="Stops">
          {ZOOM_STOPS.map((name, i) => (
            <li key={name} style={i === LAST_STOP ? { flex: "0 0 auto" } : undefined}>
              <button type="button" onClick={() => zoomTo(i)} aria-current={i === stop ? "step" : undefined}>
                <span className="zoom-track__name">{name}</span>
                {i < LAST_STOP && (
                  <span className="movie-track__rail">
                    <span
                      ref={(el) => {
                        fills.current[i] = el;
                      }}
                      className="movie-track__fill"
                      style={{ transform: "scaleX(0)" }}
                    />
                  </span>
                )}
              </button>
            </li>
          ))}
        </ol>
        <GlassKey onClick={closeZoom} aria-label="Leave the zoom">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M7 7l10 10M17 7L7 17" />
          </svg>
        </GlassKey>
      </div>
    </motion.div>
  );
}
