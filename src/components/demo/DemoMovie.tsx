"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { summarize, useAccountViews } from "@/store/selectors";
import { formatMoney } from "@/domain/commercial";
import type { Draft } from "@/domain/letter";
import { CountUp } from "../CountUp";
import { useFalconStore } from "@/store/useFalconStore";
import { useTourStore } from "@/store/useTourStore";
import { unbroken } from "../guide/motion";
import { GlassKey } from "../guide/GlassKey";
import { Answers, Letter } from "../guide/Letter";
import { Receipts } from "../guide/Receipts";
import {
  LAST_SCENE,
  MOVIE_KEY,
  MOVIE_SCENES,
  advanceDemo,
  answerTour,
  sentThisWeek,
  applyDemoStep,
  demoPlan,
  movieContext,
  taughtBy,
  tourDraft,
  type KeyId,
  type MovieContext,
  type MovieStat,
} from "./script";

/**
 * The guided tour's screen: one line at a time at the foot of the frame, the
 * thing being asked when there is one, and controls that keep out of the way.
 *
 * This component is also the tour's clock. It counts each scene's seconds,
 * fires the scene's cue, sends the falcon where the scene wants it, and moves
 * on when the scene is over or has been answered; the camera director reads
 * the same scene and pause state from the store. When the last scene ends the
 * tour simply stops being there: the camera is already where the app rests.
 *
 * Space plays and pauses, ← and → step between scenes, Esc leaves. Dragging
 * the forest pauses the tour so the viewer can look around.
 */

const EASE = [0.2, 0.8, 0.2, 1] as const;
const STATIC_BUILD = process.env.NEXT_PUBLIC_TERRITORY_STATIC === "1";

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
  const reduce = useReducedMotion();
  const views = useAccountViews();
  const state = useTerritoryStore();

  // The clock belongs to one visit to one scene: `demo` is a new object every
  // time a scene starts (or restarts), so it doubles as that visit's identity.
  const clock = useRef<{ visit: object | null; t: number; fired: boolean }>({ visit: null, t: 0, fired: false });
  const [firedVisit, setFiredVisit] = useState<object | null>(null);
  const fired = firedVisit === demo;
  const answers = useTourStore();
  const landed = useFalconStore((s) => s.arrived === s.trip);
  const fill = useRef<HTMLSpanElement>(null);
  const playButton = useRef<HTMLButtonElement>(null);

  const scene = demo.active ? MOVIE_SCENES[demo.step] : undefined;

  const go = useCallback((step: number) => {
    const s = useTerritoryStore.getState();
    const target = Math.max(0, Math.min(LAST_SCENE, step));
    const here = MOVIE_SCENES[s.demo.step];
    // Past the end there is only the forest.
    if (step > LAST_SCENE) return s.exitDemo();
    // Stepping past a question is not a yes.
    if (target === s.demo.step + 1 && here.asks) return answerTour(false);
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
      if (!s.demoPaused) {
        // A question keeps its place on the timeline for as long as it takes to answer.
        c.t = current.asks ? Math.min(current.seconds, c.t + dt) : c.t + dt;
        if (current.cue && !c.fired && c.t >= current.cue.at) {
          c.fired = true;
          current.cue.run(demoPlan());
          setFiredVisit(s.demo);
        }
        if (c.t >= current.seconds && !current.asks) {
          if (s.demo.step >= LAST_SCENE) s.exitDemo();
          else advanceDemo();
          return;
        }
      }
      if (fill.current) fill.current.style.transform = `scaleX(${Math.min(1, c.t / current.seconds)})`;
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
        s.setDemoPaused(!s.demoPaused);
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

  // Keyboard users land on the player when the tour starts.
  useEffect(() => {
    if (demo.active) playButton.current?.focus({ preventScroll: true });
  }, [demo.active]);

  const context = useMemo(() => (demo.active ? movieContext(state, views, summarize(views), answers) : null), [demo.active, state, views, answers]);

  // The falcon goes where the scene goes: once per visit, and never again for a number that changed.
  const flown = useRef<object | null>(null);
  useEffect(() => {
    if (!demo.active) {
      flown.current = null;
      return;
    }
    if (!context || !scene || flown.current === demo) return;
    flown.current = demo;
    useFalconStore.getState().fly(scene.fly(context.plan, context));
  }, [demo, context, scene]);
  useClaudeDraft(demo.active);
  const awake = useAwake(demo.active);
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
          data-demo-state={paused ? "paused" : scene.asks ? "asking" : "playing"}
          data-demo-cue={fired ? "fired" : "waiting"}
        >
          <div className={`movie-shade ${scene.asks || scene.receipts ? "is-reading" : ""}`} aria-hidden />

          <section role="region" aria-label="Guided tour" className="movie-words">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={scene.id}
                className="movie-said"
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, filter: "blur(8px)" }}
                animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, filter: "blur(6px)" }}
                transition={{ duration: reduce ? 0.15 : 0.55, ease: EASE }}
              >
                <div aria-live="polite">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={fired && caption.line !== scene.caption(context!).line ? "after" : "before"}
                      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, filter: "blur(6px)" }}
                      animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: reduce ? 0.15 : 0.5, ease: EASE }}
                    >
                      <h2 className="movie-line display">{unbroken(caption.line)}</h2>
                      {caption.sub && <p className="movie-sub">{caption.sub}</p>}
                    </motion.div>
                  </AnimatePresence>
                </div>
                {stats.length > 0 && (
                  <dl className="movie-stats">
                    {stats.map((st) => (
                      <div key={st.label}>
                        <dt>{st.label}</dt>
                        <dd className="num" style={{ color: st.tone }}>
                          <CountUp value={st.value} format={FORMAT[st.format]} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                <Asking scene={scene} context={context!} landed={landed || !!reduce} />
              </motion.div>
            </AnimatePresence>
          </section>

          <div className="movie-controls" data-awake={awake || paused || undefined}>
            <GlassKey onClick={() => go(demo.step - 1)} disabled={demo.step === 0} aria-label="Previous scene">
              <Icon d="M7 6v12M18 6.2v11.6L9.2 12z" />
            </GlassKey>
            <GlassKey big ref={playButton} onClick={() => setPaused(!paused)} aria-label={paused ? "Play" : "Pause"} aria-pressed={paused}>
              <Icon d={paused ? "M8 5.2v13.6L18.6 12z" : "M8 5.5h2.6v13H8zM13.4 5.5H16v13h-2.6z"} />
            </GlassKey>
            <GlassKey onClick={() => go(demo.step + 1)} aria-label="Next scene">
              <Icon d="M17 6v12M6 6.2v11.6l8.8-5.8z" />
            </GlassKey>
            <ol className="movie-track" aria-label="Scenes">
              {MOVIE_SCENES.map((sc, i) => (
                <li key={sc.id} style={{ flexGrow: sc.seconds }}>
                  <button
                    type="button"
                    onClick={() => go(i)}
                    aria-label={`Scene ${i + 1} of ${MOVIE_SCENES.length}: ${sc.kicker}`}
                    aria-current={i === demo.step ? "step" : undefined}
                    title={sc.kicker}
                  >
                    <span className="movie-track__rail">
                      <span ref={i === demo.step ? fill : undefined} className="movie-track__fill" style={{ transform: `scaleX(${i < demo.step ? 1 : 0})` }} />
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <GlassKey onClick={exitDemo} aria-label="Leave the tour">
              <Icon d="M7 7l10 10M17 7L7 17" stroke />
            </GlassKey>
          </div>

          <Key taught={taught} now={scene.teaches} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** What the scene puts in the viewer's hands, once the falcon has brought it. */
function Asking({ scene, context, landed }: { scene: (typeof MOVIE_SCENES)[number]; context: MovieContext; landed: boolean }) {
  const name = useTerritoryStore((s) => s.viewerName);
  const tour = context.plan.tour;
  // The letter on screen never changes under someone who is reading it.
  const [draft] = useState(() => (scene.asks === "letter" && tour ? tourDraft(tour) : null));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (landed) setReady(true);
    // The falcon may have been held up (a hidden tab, a very slow device): never keep the question from anyone.
    const t = setTimeout(() => setReady(true), 5000);
    return () => clearTimeout(t);
  }, [landed]);

  if (scene.asks === "letter" && tour && draft) {
    const r = tour.rescue;
    if (!ready) return null;
    return (
      <>
        <Letter accountId={r.accountId} to={r.contact} accountName={r.accountName} draft={draft} from={name} reasons={r.reasons} onAnswer={(yes) => answerTour(yes)} />
        <p className="guide-note">This is demo data. No email leaves this page.</p>
      </>
    );
  }
  if (scene.asks) return ready ? <Answers yes={scene.asks === "trust" ? "Yes, handle them" : "Send it"} no={scene.asks === "trust" ? "Keep asking me" : "Not now"} onYes={() => answerTour(true)} onNo={() => answerTour(false)} /> : null;
  if (scene.receipts && tour) {
    return (
      <Receipts
        label="What was sent this week"
        rows={sentThisWeek(context.plan, context.approved).map((s) => ({ id: s.accountId, accountName: s.accountName, who: s.contact.name, what: "follow-up", status: s.replied ? "Replied" : "Sent", good: s.replied }))}
      />
    );
  }
  return null;
}

/** Ask Claude for the letter as the tour opens; the built-in one stands until it arrives, and whenever it doesn't. */
function useClaudeDraft(active: boolean) {
  const seller = useTerritoryStore((s) => s.profile.id);
  const source = useTerritoryStore((s) => s.profile.source);
  useEffect(() => {
    if (!active || STATIC_BUILD || source === "researched" || useTourStore.getState().draftFor === seller) return;
    const stop = new AbortController();
    fetch("/api/followup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seller }), signal: stop.signal })
      .then((r) => (r.ok ? (r.json() as Promise<Draft>) : null))
      .then((draft) => draft && useTourStore.setState({ draft, draftFor: seller }))
      .catch(() => {});
    return () => stop.abort();
  }, [active, seller, source]);
}

/** True for a moment after the pointer moves or a key is pressed: the controls fade back when nobody is using them. */
function useAwake(active: boolean) {
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    if (!active) return;
    let t = 0;
    const wake = () => {
      setAwake(true);
      window.clearTimeout(t);
      t = window.setTimeout(() => setAwake(false), 2600);
    };
    wake();
    window.addEventListener("pointermove", wake, { passive: true });
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", wake);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [active]);
  return awake;
}

/** The five signs of the forest, lit as the tour teaches them. Only the one on screen is spelled out. */
function Key({ taught, now }: { taught: Set<KeyId>; now?: KeyId }) {
  return (
    <ul className="movie-key" aria-label="How to read the forest">
      {MOVIE_KEY.map((k) => (
        <li key={k.id} className={`${taught.has(k.id) ? "is-known" : ""} ${now === k.id ? "is-now" : ""}`} aria-hidden={!taught.has(k.id)}>
          <KeyGlyph id={k.id} />
          {now === k.id && (
            <span>
              {k.sign} = {k.means}
            </span>
          )}
        </li>
      ))}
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
