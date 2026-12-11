"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { summarize, useAccountViews } from "@/store/selectors";
import { formatMoney } from "@/domain/commercial";
import { CountUp } from "../CountUp";
import {
  LAST_SCENE,
  MOVIE_KEY,
  MOVIE_SCENES,
  advanceDemo,
  applyDemoStep,
  demoPlan,
  movieContext,
  taughtBy,
  type KeyId,
  type MovieStat,
} from "./script";

/**
 * The demo film's screen: captions across the foot of the frame, a key in the
 * top corner that lights up as each idea is taught, and a player bar (previous, play or pause,
 * next, a scrubber with one segment per scene, exit).
 *
 * This component is also the film's clock. It counts each scene's seconds,
 * fires the scene's cue, and moves on when the scene is over; the camera
 * director reads the same scene and pause state from the store.
 *
 * Space plays and pauses, ← and → step between scenes, Esc exits. Dragging
 * the forest pauses the film so the viewer can look around.
 */

const EASE = [0.2, 0.8, 0.2, 1] as const;
const SHADOW_LINE = "0 2px 28px rgba(6,10,8,0.6), 0 1px 3px rgba(6,10,8,0.5)";
const SHADOW_SUB = "0 1px 14px rgba(6,10,8,0.7), 0 1px 2px rgba(6,10,8,0.55)";

const FORMAT: Record<MovieStat["format"], (n: number) => string> = {
  number: (n) => String(Math.round(n)),
  money: (n) => formatMoney(n),
  days: (n) => String(Math.round(n)),
};

export function DemoMovie() {
  const demo = useTerritoryStore((s) => s.demo);
  const paused = useTerritoryStore((s) => s.demoPaused);
  const setPaused = useTerritoryStore((s) => s.setDemoPaused);
  const exitDemo = useTerritoryStore((s) => s.exitDemo);
  const isCompact = useTerritoryStore((s) => s.isCompact);
  const reduce = useReducedMotion();
  const views = useAccountViews();
  const state = useTerritoryStore();

  // The clock belongs to one visit to one scene: `demo` is a new object every
  // time a scene starts (or restarts), so it doubles as that visit's identity.
  const clock = useRef<{ visit: object | null; t: number; fired: boolean }>({ visit: null, t: 0, fired: false });
  const [firedVisit, setFiredVisit] = useState<object | null>(null);
  const fired = firedVisit === demo;
  const fill = useRef<HTMLSpanElement>(null);
  const playButton = useRef<HTMLButtonElement>(null);

  const film = useTerritoryStore((s) => s.tour === "film");
  const scene = demo.active && film ? MOVIE_SCENES[demo.step] : undefined;
  const last = demo.step >= LAST_SCENE;

  const go = useCallback((step: number) => {
    const s = useTerritoryStore.getState();
    const target = Math.max(0, Math.min(LAST_SCENE, step));
    const here = MOVIE_SCENES[s.demo.step];
    // Stepping forward once the cue has played carries straight on; anything
    // else (skipping a cue, going back, jumping) replays the story to there.
    if (target === s.demo.step + 1 && (!here.cue || clock.current.fired)) advanceDemo();
    else applyDemoStep(target);
    if (useTerritoryStore.getState().demoPaused) useTerritoryStore.getState().setDemoPaused(false);
  }, []);

  // The clock.
  useEffect(() => {
    if (!demo.active) return;
    let raf = 0;
    let before = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      // A tab left in the background resumes where it was, not a minute on.
      const dt = Math.min(1, (now - before) / 1000);
      before = now;
      const s = useTerritoryStore.getState();
      if (!s.demo.active) return;
      const c = clock.current;
      if (c.visit !== s.demo) {
        c.visit = s.demo;
        c.t = 0;
        c.fired = false;
      }
      const current = MOVIE_SCENES[s.demo.step];
      const holding = s.demo.step >= LAST_SCENE;
      if (!s.demoPaused && !holding) {
        c.t += dt;
        if (current.cue && !c.fired && c.t >= current.cue.at) {
          c.fired = true;
          current.cue.run(demoPlan());
          setFiredVisit(s.demo);
        }
        if (c.t >= current.seconds) {
          advanceDemo();
          return;
        }
      }
      if (fill.current) fill.current.style.transform = `scaleX(${holding ? 1 : Math.min(1, c.t / current.seconds)})`;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [demo.active]);

  // Keys. A focused button keeps Space and Enter for itself.
  useEffect(() => {
    if (!demo.active) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const s = useTerritoryStore.getState();
      if (e.key === " " || e.key === "k") {
        if (el?.tagName === "BUTTON" && e.key === " ") return;
        e.preventDefault();
        if (s.demo.step < LAST_SCENE) s.setDemoPaused(!s.demoPaused);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        go(s.demo.step + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(s.demo.step - 1);
      } else if (e.key === "Escape") {
        s.exitDemo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [demo.active, go]);

  // Keyboard users land on the player when the film starts.
  useEffect(() => {
    if (demo.active) playButton.current?.focus({ preventScroll: true });
  }, [demo.active]);

  const context = useMemo(() => (demo.active ? movieContext(state, views, summarize(views)) : null), [demo.active, state, views]);
  const caption = scene && context ? (fired && scene.after ? scene.after(context) : scene.caption(context)) : null;
  const stats = scene && context ? (scene.stats?.(context) ?? []) : [];
  const taught = useMemo(() => new Set(taughtBy(demo.step)), [demo.step]);

  return (
    <AnimatePresence>
      {scene && caption && (
        <motion.div
          key="movie"
          className="absolute inset-0 z-40 pointer-events-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0.01 : 0.6 }}
          data-demo-scene={scene.id}
          data-demo-step={demo.step}
          data-demo-state={last ? "ended" : paused ? "paused" : "playing"}
          data-demo-cue={fired ? "fired" : "waiting"}
        >
          {/* A cinema vignette: the forest keeps the middle of the frame, the words get a dark foot to stand on. */}
          <div className="movie-vignette" aria-hidden />

          {!last && (
            <div
              className={`absolute ${
                isCompact ? "left-3 top-[calc(max(14px,env(safe-area-inset-top))+52px)]" : "left-10 top-[calc(max(14px,env(safe-area-inset-top))+62px)]"
              }`}
            >
              <Key taught={taught} now={scene.teaches} />
            </div>
          )}

          <section
            role="region"
            aria-label="Demo film"
            className={`absolute inset-x-0 bottom-0 flex flex-col ${
              isCompact ? "gap-3 px-4 pb-[max(10px,env(safe-area-inset-bottom))]" : "gap-5 px-10 pb-6"
            }`}
          >
            <div className={isCompact ? "" : "max-w-[720px]"}>
              {last && <Key taught={taught} full />}
              <div aria-live="polite">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${scene.id}:${fired && scene.after ? "after" : "before"}`}
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={{ duration: reduce ? 0.15 : 0.5, ease: EASE }}
                  >
                    <div className="movie-kicker">
                      <span className="movie-kicker__rule" aria-hidden />
                      {scene.kicker}
                    </div>
                    <h2
                      className={`display text-balance ${isCompact ? "text-[25px] mt-2" : "text-[42px] mt-3"}`}
                      style={{ textShadow: SHADOW_LINE, lineHeight: 1.08 }}
                    >
                      {caption.line}
                    </h2>
                    <p
                      className={`text-pretty text-paper-80 ${isCompact ? "text-[14px] mt-2 leading-snug" : "text-[17px] mt-3 leading-relaxed max-w-[600px]"}`}
                      style={{ textShadow: SHADOW_SUB }}
                    >
                      {caption.sub}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              {stats.length > 0 && (
                <dl className={`flex items-end ${isCompact ? "gap-5 mt-3" : "gap-8 mt-5"}`}>
                  {stats.map((st) => (
                    <div key={`${scene.id}:${st.label}`}>
                      <dt className="eyebrow !text-paper-60">{st.label}</dt>
                      <dd className={`num font-semibold ${isCompact ? "text-[22px]" : "text-[28px]"}`} style={{ textShadow: SHADOW_LINE, color: st.tone }}>
                        <CountUp value={st.value} format={FORMAT[st.format]} />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              {last && (
                <div className="flex flex-wrap items-center gap-2 mt-5 pointer-events-auto">
                  <button type="button" className="btn btn-primary" onClick={exitDemo}>
                    Explore the forest
                  </button>
                  <button type="button" className="btn" onClick={() => applyDemoStep(0)}>
                    Watch again
                  </button>
                </div>
              )}
            </div>

            <div className="movie-bar glass glass-pill pointer-events-auto">
              <button type="button" className="movie-btn" onClick={() => go(demo.step - 1)} aria-label="Previous scene">
                <Icon d="M6 5v14M19 5.5v13L9 12z" />
              </button>
              {last ? (
                <button ref={playButton} type="button" className="movie-btn" onClick={() => applyDemoStep(0)} aria-label="Watch again">
                  <Icon d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5" stroke />
                </button>
              ) : (
                <button
                  ref={playButton}
                  type="button"
                  className="movie-btn movie-btn--main"
                  onClick={() => setPaused(!paused)}
                  aria-label={paused ? "Play" : "Pause"}
                  aria-pressed={paused}
                >
                  <Icon d={paused ? "M7 4.5v15l12.5-7.5z" : "M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"} />
                </button>
              )}
              <button type="button" className="movie-btn" onClick={() => go(demo.step + 1)} disabled={last} aria-label="Next scene">
                <Icon d="M18 5v14M5 5.5v13L15 12z" />
              </button>

              <ol className="movie-track" aria-label="Scenes">
                {MOVIE_SCENES.map((sc, i) => (
                  <li key={sc.id} style={{ flexGrow: i === LAST_SCENE ? 2.5 : sc.seconds }}>
                    <button
                      type="button"
                      onClick={() => go(i)}
                      aria-label={`Scene ${i + 1} of ${MOVIE_SCENES.length}: ${sc.kicker}`}
                      aria-current={i === demo.step ? "step" : undefined}
                      title={sc.kicker}
                    >
                      <span className="movie-track__rail">
                        <span
                          ref={i === demo.step ? fill : undefined}
                          className="movie-track__fill"
                          style={{ transform: `scaleX(${i < demo.step ? 1 : 0})` }}
                        />
                      </span>
                    </button>
                  </li>
                ))}
              </ol>

              {!isCompact && !last && (
                <span className="text-[11px] text-paper-40 hidden lg:inline-flex items-center gap-1 mr-1" aria-hidden>
                  <span className="kbd">Space</span>
                  <span className="kbd">←</span>
                  <span className="kbd">→</span>
                </span>
              )}
              <button type="button" className="movie-btn movie-btn--text" onClick={exitDemo} aria-label="Exit the demo film">
                {isCompact ? <Icon d="M6 6l12 12M18 6L6 18" stroke /> : "Exit"}
              </button>
            </div>
          </section>

          {/* Paused: say so, and say how to carry on. */}
          <AnimatePresence>
            {paused && !last && (
              <motion.div
                className="absolute left-1/2 -translate-x-1/2 top-[calc(max(14px,env(safe-area-inset-top))+56px)] glass glass-pill px-4 py-2 text-[12.5px] text-paper-80"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                role="status"
              >
                Paused. Look around, then press play.
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The key: five signs and what they mean, filled in as the film teaches them. */
function Key({ taught, now, full = false }: { taught: Set<KeyId>; now?: KeyId; full?: boolean }) {
  return (
    <ul className={`movie-key ${full ? "is-full" : ""}`} aria-label="How to read the forest">
      {MOVIE_KEY.map((k) => {
        const known = taught.has(k.id);
        // While the film runs, only the idea on screen is spelled out; the
        // rest are lit signs. The recap under the last caption spells them all.
        const spell = known && (full || now === k.id);
        return (
          <li key={k.id} className={`${known ? "is-known" : ""} ${now === k.id ? "is-now" : ""}`} aria-hidden={!known}>
            <KeyGlyph id={k.id} />
            {spell && (
              <span>
                <b>{k.sign}</b> is {k.means}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const GLYPH: Record<KeyId, string> = {
  tree: "M12 21v-7M12 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z",
  height: "M12 21V3M7.5 7.5L12 3l4.5 4.5M8 21h8",
  branches: "M12 21v-8M12 13L6 6M12 13l6-7M12 16l-4-2M12 10V4",
  canopy: "M6.5 15a4.5 4.5 0 0 1 .6-8.9 5.5 5.5 0 0 1 10.3 1.3A4 4 0 0 1 17 15zM12 15v6",
  fruit: "M12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 9V4M12 6c1.5-2 3.5-2.5 5-2",
};

function KeyGlyph({ id }: { id: KeyId }) {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={GLYPH[id]} />
    </svg>
  );
}

function Icon({ d, stroke = false }: { d: string; stroke?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill={stroke ? "none" : "currentColor"}
      stroke="currentColor"
      strokeWidth={stroke ? 2 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}
