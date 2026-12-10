"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useSkyStore } from "@/store/useSkyStore";
import { DEFAULT_PROFILE } from "@/data/profiles";
import { useGenesisStore } from "@/store/useGenesisStore";
import { BEATS } from "@/three/genesis/timeline";
import { genesisDom } from "@/three/genesis/GenesisDirector";

/**
 * A line that follows the viewer's own clock, and the sky they are actually
 * looking at: the line about gold light only appears while the sun is low,
 * not for the whole evening.
 */
function skyLine(hours: number, sky: string) {
  if (sky === "Northern lights") return "The northern lights are out over your territory tonight.";
  if (sky === "Night" || sky === "Before dawn") {
    return hours >= 3 && hours < 9 ? "Up before the sun. The forest is still asleep." : "Working late. The forest is asleep, but your pipeline isn't.";
  }
  if (sky === "Sunrise" || sky === "Early morning") return "Good morning. Your territory is waking up.";
  if (sky === "Golden hour" || sky === "Sunset") return "Good evening. The light is going gold over your accounts.";
  if (hours < 12) return "Good morning. The forest is up before you.";
  return "Good afternoon. Here is how the day is growing.";
}

const SHADOW_H = "0 2px 30px rgba(6,10,8,0.45)";
const SHADOW_P = "0 1px 16px rgba(6,10,8,0.5)";
const EASE = [0.2, 0.8, 0.2, 1] as const;

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];

/** How long the hello after onboarding stays up. */
const WELCOME_MS = 5200;

/**
 * The words over the opening. While the genesis builds the territory, one
 * short line at a time says what is happening; as the account trees rise the
 * greeting takes over, says hello and introduces the platform, and is gone
 * the moment the camera settles. After onboarding it comes back briefly to
 * say the new territory is ready.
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
  const paper = useGenesisStore((s) => s.paper);
  const filming = useGenesisStore((s) => s.running && s.mode === "full");
  const hours = useSkyStore((s) => s.readout.hours);
  const skyLabel = useSkyStore((s) => s.readout.label);

  const [welcoming, setWelcoming] = useState(0);
  useEffect(() => {
    if (!welcomeNonce) return;
    setWelcoming(welcomeNonce);
    const t = setTimeout(() => setWelcoming(0), WELCOME_MS);
    return () => clearTimeout(t);
  }, [welcomeNonce]);

  const arriving = beat === "greeting" && !introDone;
  const line = introDone || !beat || beat === "greeting" ? null : (BEATS.find((b) => b.id === beat)?.line ?? null);
  return (
    <>
    {filming && !introDone && (
      <>
        {/* How far through the film we are: a hairline, so nobody wonders how long this lasts. */}
        <div className={`genesis-progress ${paper ? "is-ink" : ""}`} aria-hidden>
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
    <AnimatePresence mode="wait">
      {line ? (
        <motion.div
          key={`beat-${beat}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.55, ease: EASE }}
          className={`genesis-caption ${paper ? "is-ink" : ""} absolute inset-x-0 bottom-[17%] md:bottom-[12%] z-20 flex flex-col items-center text-center pointer-events-none px-6`}
          role="status"
        >
          <p className="display text-[24px] md:text-[38px] leading-[1.1] max-w-[720px]">{line}</p>
        </motion.div>
      ) : arriving ? (
        <motion.div
          key="intro-title"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 1.0, delay: 0.15, ease: EASE }}
          // Low in the frame: the establishing shot keeps the flagship and the sky above it.
          className="absolute inset-x-0 bottom-[17%] md:bottom-[11%] z-20 flex flex-col items-center text-center pointer-events-none px-6"
        >
          <span
            className="eyebrow px-3 py-1.5 rounded-full"
            style={{ color: "var(--color-paper)", background: "rgba(13,16,14,0.42)", backdropFilter: "blur(8px)" }}
          >
            Your accounts are ready
          </span>
          <h1 className="display text-[34px] md:text-[56px] leading-[1.05] mt-4" style={{ textShadow: SHADOW_H }}>
            {name ? (
              <>
                Hey {name},<br />
                welcome to your territory.
              </>
            ) : (
              "Welcome to your territory."
            )}
          </h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.1, delay: 0.9 }}
            className="text-[15px] md:text-[17px] text-paper-80 mt-4 max-w-[600px] leading-relaxed"
            style={{ textShadow: SHADOW_P }}
          >
            I&rsquo;m Territory. I grow your book of business into a forest, one tree for every account. Height is
            potential, the canopy is engagement health, and fruit is pipeline.
          </motion.p>
          {skyLabel !== "" && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1.1, delay: 2.2 }}
              className="text-[12.5px] md:text-[13px] text-paper-60 mt-3"
              style={{ textShadow: SHADOW_P }}
            >
              {skyLine(hours, skyLabel)}
            </motion.p>
          )}
        </motion.div>
      ) : welcoming && introDone ? (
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
          <h2 className="display text-[30px] md:text-[46px] leading-[1.08] mt-3 first:mt-0" style={{ textShadow: SHADOW_H }}>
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
