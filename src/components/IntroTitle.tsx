"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useGuideStore } from "@/store/useGuideStore";
import { teaser } from "@/domain/day";
import { Said } from "./guide/Said";
import { useWaiting } from "@/store/useWaiting";
import { DEFAULT_PROFILE } from "@/data/profiles";
import { useGenesisStore } from "@/store/useGenesisStore";
import { greeting } from "@/domain/greeting";
import { genesisDom } from "@/three/genesis/GenesisDirector";

const SHADOW_H = "0 2px 30px rgba(6,10,8,0.45)";
const SHADOW_P = "0 1px 16px rgba(6,10,8,0.5)";
const EASE = [0.2, 0.8, 0.2, 1] as const;

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];

/** How long the hello after onboarding stays up. */
const WELCOME_MS = 5200;

/**
 * The words around the opening. The film itself is wordless; as the account
 * trees rise, someone coming back is greeted the way Claude or ChatGPT would
 * ("Good morning, Sam", "Hello, night owl"), with the one thing worth knowing
 * today if there is one (a first visit is welcomed by the guide instead,
 * after the film). After a change of seller it comes back briefly to say the
 * new territory is ready.
 */
export function IntroTitle() {
  const introDone = useTerritoryStore((s) => s.introDone);
  const name = useTerritoryStore((s) => s.viewerName);
  const welcomeNonce = useTerritoryStore((s) => s.welcomeNonce);
  const company = useTerritoryStore((s) => s.profile.company);
  // The built-in example territory isn't "yours", so it isn't announced as such.
  const isDefault = useTerritoryStore((s) => s.profile.id === DEFAULT_PROFILE.id);
  const count = useTerritoryStore((s) => s.accounts.length);
  const beat = useGenesisStore((s) => s.beat);
  const paper = useGenesisStore((s) => s.paper && s.cosmosDone);
  const filming = useGenesisStore((s) => s.running && s.mode === "full");
  // The visitor's own clock, read once: the greeting doesn't change under them.
  const [now] = useState(() => new Date());

  const [welcoming, setWelcoming] = useState(0);
  useEffect(() => {
    if (!welcomeNonce) return;
    setWelcoming(welcomeNonce);
    const t = setTimeout(() => setWelcoming(0), WELCOME_MS);
    return () => clearTimeout(t);
  }, [welcomeNonce]);

  const firstVisit = useGuideStore((s) => s.stage === "arrival");
  const news = teaser(useWaiting());
  const arriving = beat === "greeting" && !introDone;
  return (
    <>
    {filming && !introDone && (
      <>
        {/* How far through the film we are: a hairline, so nobody wonders how long this lasts. */}
        <div className="genesis-progress" aria-hidden>
          <span
            ref={(el) => {
              genesisDom.bar = el;
              return () => {
                genesisDom.bar = null;
              };
            }}
          />
        </div>
        {/* The top bar waits while the page is white; skipping stays in reach (any click or key skips too). */}
        {paper && (
          <button type="button" className="genesis-skip" onClick={() => useTerritoryStore.getState().setIntroDone()}>
            Skip intro
          </button>
        )}
      </>
    )}
    {/* Someone coming back: hello, and the one thing worth knowing. A first visit is met by the falcon (guide/Arrival). */}
    <AnimatePresence>
      {arriving && !firstVisit && (
        <motion.div key="hello" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease: EASE }} className="absolute inset-0 z-20 pointer-events-none">
          <Said id="hello" label="Greeting" line={greeting(now, name)} sub={news ?? undefined} />
        </motion.div>
      )}
    </AnimatePresence>
    <AnimatePresence mode="wait">
      {welcoming && introDone ? (
        <motion.div
          key={`welcome-${welcoming}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.9, delay: 0.5, ease: EASE }}
          className="absolute inset-x-0 md:left-[372px] md:right-6 bottom-[19%] md:bottom-[15%] z-20 flex flex-col items-center text-center pointer-events-none px-6"
          role="status"
        >
          {!isDefault && (
          <span
            className="eyebrow px-3 py-1.5 rounded-full"
            style={{ color: "var(--color-paper)", background: "rgba(13,16,14,0.42)", backdropFilter: "blur(8px)" }}
          >
            Selling for {company}
          </span>
          )}
          <h2 className="display text-[34px] md:text-[52px] leading-[1.08] mt-3 first:mt-0" style={{ textShadow: SHADOW_H }}>
            {name ? `Hey ${name}, your accounts are ready.` : "Your accounts are ready."}
          </h2>
          <p className="text-[14px] md:text-[15px] text-paper-80 mt-3 max-w-[520px]" style={{ textShadow: SHADOW_P }}>
            {WORDS[count] ?? count} target accounts grown from your ICP. Hover a tree to read it, and click to walk in.
          </p>
        </motion.div>
      ) : null}
    </AnimatePresence>
    </>
  );
}
