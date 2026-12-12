"use client";

import { CAVE_ARRIVAL_S } from "@/three/falcon/lair";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useGuideStore } from "@/store/useGuideStore";
import { useFalconStore } from "@/store/useFalconStore";
import { hasOnboarded, hasToured, markToured } from "@/store/persistence";
import { FEATURED } from "@/data/profiles";
import type { SellerRole } from "@/domain/profile";
import { applyDemoStep } from "../demo/script";
import { CompanyPicker } from "../onboarding/CompanyPicker";
import { openedFromDeepLink, settleSeller } from "../onboarding/seller";
import { GlassKey } from "./GlassKey";
import { Said } from "./Said";
import { GUIDE_EASE } from "./motion";

const ROLES: { id: SellerRole; label: string; does: string }[] = [
  { id: "AE", label: "Account executive", does: "I close deals" },
  { id: "SDR", label: "Sales development", does: "I open doors" },
  { id: "AM", label: "Account manager", does: "I grow customers" },
];
const COMPANIES = FEATURED.map((p) => ({ id: p.profile.id, name: p.profile.company, title: p.profile.product }));
// A full landing includes the recoil in the legs and the closing wings.
const REST_MS = 900;
const DEADLINE_MS = (CAVE_ARRIVAL_S + 2.6) * 1000;

type Step = "hello" | "company" | "role" | "name";

/** A first visit: somebody has to be shown around. Decided once, as the page hydrates. */
export function beginArrival() {
  if (hasOnboarded()) return;
  // `?settle` is for still pictures: nothing starts by itself on a linked territory.
  if (openedFromDeepLink() && (hasToured() || new URLSearchParams(window.location.search).has("settle"))) return;
  useGuideStore.getState().set({ stage: "arrival" });
}

/**
 * The first minute. When the opening has finished, the camera crosses the
 * valley to the messenger's lookout, the cave high on the cliff, it flies in,
 * and the visitor is welcomed to their territory. There, with the territory below, it asks who they sell for,
 * what they do and what to call them, one tap each, and takes off straight
 * into the tour. Nothing is announced: the forest regrows around each answer
 * behind the next question.
 */
export function Arrival() {
  const active = useGuideStore((s) => s.stage === "arrival");
  const introDone = useTerritoryStore((s) => s.introDone);
  const reducedMotion = useTerritoryStore((s) => s.reducedMotion);
  const isTouch = useTerritoryStore((s) => s.isTouch);
  const isCompact = useTerritoryStore((s) => s.isCompact);
  const [step, setStep] = useState<Step>("hello");
  const [typed, setTyped] = useState("");
  const [name, setName] = useState("");
  // Once the film is over: it is a time-lapse with nothing said over it.
  const here = active && introDone;

  useEffect(() => {
    if (here) useFalconStore.getState().fly({ to: { at: "lookout" }, seconds: CAVE_ARRIVAL_S });
  }, [here]);
  // Once the opening has let go of the camera, over the valley to the cliff, turning to look back over it, and backwards into the cave.
  useEffect(() => {
    if (!active || !introDone) return;
    useGuideStore.getState().set({ shot: { seconds: CAVE_ARRIVAL_S, move: { from: { on: "lookout", outside: 190 }, to: { on: "lookout" } } } });
  }, [active, introDone]);

  // The welcome, then the first question, or the tour if the link already answered it.
  useEffect(() => {
    if (!here || step !== "hello") return;
    const trip = useFalconStore.getState().trip;
    const advance = () => openedFromDeepLink() ? begin() : setStep("company");
    // The ordinary greeting waits for contact. A renderer that never
    // reports a landing must not hold the visitor at the welcome.
    const deadline = setTimeout(advance, reducedMotion ? 1700 : DEADLINE_MS);
    let finish: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      if (useFalconStore.getState().arrived !== trip || finish !== undefined) return;
      clearTimeout(deadline);
      finish = setTimeout(advance, reducedMotion ? 1150 : REST_MS);
    };
    const unsubscribe = useFalconStore.subscribe(check);
    check();
    return () => {
      unsubscribe();
      clearTimeout(deadline);
      clearTimeout(finish);
    };
  }, [here, step, reducedMotion]);

  useEffect(() => {
    if (!here || !introDone) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && leave();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [here, introDone]);

  const choose = (choice: Parameters<typeof settleSeller>[0]) => {
    settleSeller(choice);
    if (choice) setStep("role");
    else begin();
  };
  const finish = () => {
    if (name.trim()) useTerritoryStore.getState().setViewerName(name);
    begin();
  };

  return (
    <AnimatePresence>
      {here && (
        <motion.div
          key="arrival"
          className="absolute inset-0 z-40 pointer-events-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: GUIDE_EASE }}
          data-arrival={step}
        >
          {step === "hello" && (
            <Said id="hello" label="Welcome" line="Welcome to your territory." />
          )}
          {step === "company" && (
            <Said id="company" label="Who do you sell for?" reading line="Who do you sell for?" sub="I’ll grow a forest from the companies you sell to.">
              <div className="guide-choice">
                <CompanyPicker companies={COMPANIES} activeId={null} size={isCompact ? 38 : 46} onPick={(id) => choose({ preset: id })} />
                <form
                  className="guide-field"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (typed.trim().length > 1) choose({ company: typed });
                  }}
                >
                  <input
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    placeholder="Or type your company"
                    aria-label="Company you sell for"
                    autoComplete="organization"
                    spellCheck={false}
                    maxLength={60}
                  />
                  <button type="submit" className="guide-go" disabled={typed.trim().length < 2} aria-label="Continue">
                    →
                  </button>
                </form>
              </div>
              <div className="guide-answers">
                <button type="button" className="guide-quiet guide-quiet--first" onClick={() => choose(null)}>
                  I’m just looking
                </button>
              </div>
              <p className="guide-note">The companies are real. The people and the dollars are made up.</p>
            </Said>
          )}
          {step === "role" && (
            <Said id="role" label="What do you do there?" reading line="And what do you do there?">
              <div className="guide-roles">
                {ROLES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      useTerritoryStore.getState().setRole(r.id);
                      setStep("name");
                    }}
                  >
                    <b>{r.does}</b>
                    <small>{r.label}</small>
                  </button>
                ))}
              </div>
            </Said>
          )}
          {step === "name" && (
            <Said id="name" label="What should I call you?" reading line="What should I call you?" sub="It’s how I’ll sign your letters.">
              <form
                className="guide-field"
                onSubmit={(e) => {
                  e.preventDefault();
                  finish();
                }}
              >
                <input
                  autoFocus={!isTouch}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="First name"
                  aria-label="Your first name"
                  autoComplete="given-name"
                  spellCheck={false}
                  maxLength={40}
                />
                <button type="submit" className="guide-go" disabled={!name.trim()} aria-label="Continue">
                  →
                </button>
              </form>
              <div className="guide-answers">
                <button type="button" className="guide-quiet guide-quiet--first" onClick={begin}>
                  Skip
                </button>
              </div>
            </Said>
          )}
          {introDone && (
            <div className="movie-controls movie-controls--end" data-awake>
              <GlassKey onClick={leave} aria-label="Explore on my own">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden>
                  <path d="M7 7l10 10M17 7L7 17" />
                </svg>
              </GlassKey>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Off it goes, and the viewer with it. */
function begin() {
  settleOnce();
  useGuideStore.getState().set({ stage: null, shot: null });
  applyDemoStep(0);
}

/** Straight to the forest, without the tour: the camera goes back down to the overview. */
function leave() {
  settleOnce();
  useGuideStore.getState().set({ stage: null, shot: null });
}

function settleOnce() {
  markToured();
  if (!openedFromDeepLink() && !hasOnboarded()) settleSeller(null);
}
