"use client";

import { CAVE_ARRIVAL_S } from "@/three/falcon/lair";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useGuideStore, useGuided } from "@/store/useGuideStore";
import { useFalconStore } from "@/store/useFalconStore";
import { useExploreStore } from "@/store/useExploreStore";
import { isImmersive, useUiStore } from "@/store/useUiStore";
import { reviewDue, useLearningStore } from "@/store/useLearningStore";
import { settled } from "@/domain/learning";
import { afterDelivery, answerChore, answerOffer, askAgain, deliver, endDay, nextChore, startDay, useDayStore } from "@/store/useDayStore";
import { checkMail, realAddress, useMailStore } from "@/intel/mail";
import { useWaiting } from "@/store/useWaiting";
import { KIND_PLURAL, TRUST_AFTER, type Chore, type ChoreKind } from "@/domain/day";
import { useAccountView } from "@/store/selectors";
import { HEALTH_HEX } from "@/domain/health";
import { CountUp } from "../CountUp";
import { countWord, type MovieShot } from "../demo/script";
import { useLiquidGlass } from "../glass/Glass";
import { Answers, Letter } from "./Letter";
import { Receipts } from "./Receipts";
import { GlassKey } from "./GlassKey";
import { Said } from "./Said";
import { GUIDE_EASE } from "./motion";

/** The round: the long glide down from the cliff to the first tree, the shorter hops after it, and time at each to watch the tree answer. */
const FIRST = 5.5;
/** How long the camera stays in the cave watching it go, before it follows. */
const SEE_OFF = 1.8;
const HOP = 2.5;
const WATCH = 2;

const WHAT: Record<ChoreKind, string> = { "follow-up": "follow-up", meeting: "asked to meet", hello: "introduction", news: "note about the news" };

/** The invitation: there is something to decide, whenever the seller likes. */
export function DayPill() {
  const guided = useGuided();
  const show = useTerritoryStore((s) => s.mode === "forest" && s.introDone && !s.onboardingOpen && !(s.isCompact && s.overviewOpen)) && !guided;
  const exploring = useExploreStore((s) => s.active);
  const immersive = useUiStore(isImmersive);
  const count = useWaiting().length;
  const ref = useRef<HTMLButtonElement>(null);
  const reviewRef = useRef<HTMLButtonElement>(null);
  const log = useLearningStore((s) => s.log);
  const journal = useTerritoryStore((s) => s.journal);
  const review = useMemo(() => reviewDue(settled(log, journal)), [log, journal]);
  const visible = show && !exploring && !immersive && (count > 0 || review);
  // The same glass, size and type as the sky's time pill at the top, so the two read as one set.
  useLiquidGlass(ref, { radius: 999, strength: 22, blur: 6, saturate: 1.6, bevel: 12, enabled: visible && count > 0, webgl: { frost: 4 } });
  useLiquidGlass(reviewRef, { radius: 999, strength: 22, blur: 6, saturate: 1.6, bevel: 12, enabled: visible && review, webgl: { frost: 4 } });
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="day"
          data-under="foot"
          className="day-pill"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.6, delay: 0.5, ease: GUIDE_EASE }}
        >
          {count > 0 && (
            <button ref={ref} type="button" className="glass glass-pill" onClick={startDay} aria-label={`Actions: ${count} ${count === 1 ? "decision" : "decisions"} waiting`}>
              <i aria-hidden />
              Actions
            </button>
          )}
          {review && (
            <button ref={reviewRef} type="button" className="glass glass-pill" onClick={() => useUiStore.getState().setLearning(true)}>
              Review the week
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The number behind the leaves, counting up as they come back. */
function Health({ accountId }: { accountId: string }) {
  const view = useAccountView(accountId);
  if (!view) return null;
  return (
    <dl className="movie-stats">
      <div>
        <dt>Health</dt>
        <dd className="num" style={{ color: HEALTH_HEX[view.health.band] }}>
          <CountUp value={view.health.score} />
        </dd>
      </div>
    </dl>
  );
}

/**
 * Start my day: one decision on screen, the letter already written, and the
 * tree it is about. The next is there as soon as one is answered. When they
 * are all answered the messenger takes every approved letter in one flight,
 * tree to tree, and each tree answers. Leaving is always one key away.
 */
export function Day() {
  const { phase, chore, queue, approved, delivered, alone, offer } = useDayStore();
  const name = useTerritoryStore((s) => s.viewerName);
  const reduced = useTerritoryStore((s) => s.reducedMotion);
  const landed = useFalconStore((s) => s.arrived === s.trip);
  const stop = phase === "sent" && chore ? approved.findIndex((c) => c.id === chore.id) : -1;
  const arrived = stop >= 0 && delivered > stop;
  const unit = useTerritoryStore(s => chore && s.businessUnitsById[chore.contact.unitId]?.name);
  const active = phase !== null;
  /** Whether the camera is already in the messenger's cave, so the next framing there is a turn, not another entrance. */
  const inCave = useRef(false);
  useEffect(() => {
    if (!active) inCave.current = false;
  }, [active]);
  useMailStore((s) => s.connected);
  const address = chore && realAddress(chore);
  useEffect(() => void checkMail(), []);

  useEffect(() => {
    const fly = useFalconStore.getState().fly;
    const look = (shot: { seconds: number; move: MovieShot }) => useGuideStore.setState({ shot });
    if (phase === "letter" && chore) {
      const t = useTerritoryStore.getState();
      if (t.activeAccountId !== chore.accountId || t.mode !== "account") t.enterAccount(chore.accountId);
      // Decided at the lookout: the letter in its keeping, the tree it is about out in the valley.
      // From the forest, into the cave backwards; from the last letter, a small turn toward this one's tree.
      const coming = inCave.current ? 0 : 170;
      inCave.current = true;
      fly({ to: { at: "lookout" }, letter: true, seconds: coming ? CAVE_ARRIVAL_S : undefined });
      look({ seconds: 12, move: { from: { on: "lookout", toward: chore.accountId, outside: coming }, to: { on: "lookout", toward: chore.accountId } } });
      // News: the branch it is about comes into bud while the seller reads.
      const wakes = chore.wakes;
      if (!wakes) return;
      const t2 = setTimeout(() => useTerritoryStore.getState().simulateTrigger(wakes), reduced ? 0 : 1600);
      return () => clearTimeout(t2);
    }
    if (phase === "sent" && chore) {
      const t = useTerritoryStore.getState();
      if (t.activeAccountId !== chore.accountId || t.mode !== "account") t.enterAccount(chore.accountId);
      const trip = stop === 0 ? FIRST : HOP;
      fly({ to: { at: "limb", accountId: chore.accountId, unitId: chore.contact.unitId }, letter: true, seconds: trip });
      const leaving = inCave.current;
      inCave.current = false;
      const follow = () =>
        look({
          seconds: trip + WATCH * 0.5 - (stop === 0 && !reduced ? SEE_OFF : 0),
          move: {
            // Out of the cave the way the viewer came in, then down to the tree.
            from: leaving ? { on: "lookout", toward: chore.accountId, outside: 200 } : { on: "tree", accountId: chore.accountId, part: "whole", turn: 0.1, close: 0.8 },
            to: { on: "landing", accountId: chore.accountId, unitId: chore.contact.unitId },
          },
        });
      // From the cave the viewer watches it drop off the lip and away down into the forest, then follows it.
      let seen: ReturnType<typeof setTimeout> | undefined;
      if (stop === 0 && !reduced) {
        look({ seconds: SEE_OFF + 1, move: { from: { on: "lookout", toward: chore.accountId }, to: { on: "lookout", toward: chore.accountId, close: 0.94 } } });
        seen = setTimeout(follow, SEE_OFF * 1000);
      } else follow();
      const there = setTimeout(() => {
        useTerritoryStore.getState().focusBusinessUnit(chore.contact.unitId || null);
        deliver();
      }, reduced ? 300 : trip * 1000);
      const on = setTimeout(afterDelivery, (reduced ? 0.3 : trip) * 1000 + WATCH * 1000);
      return () => {
        clearTimeout(there);
        clearTimeout(on);
        clearTimeout(seen);
      };
    }
    if (phase === "receipts" || phase === "trust") {
      const t = useTerritoryStore.getState();
      if (t.mode === "account") t.returnToForest();
      // Home to the lookout to ask, with the whole territory below.
      const coming = inCave.current ? 0 : 170;
      inCave.current = true;
      fly({ to: { at: "lookout" }, seconds: coming ? CAVE_ARRIVAL_S : undefined });
      look({ seconds: 14, move: { from: { on: "lookout", outside: coming }, to: { on: "lookout" } } });
    }
  }, [phase, chore, stop, reduced]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && endDay();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  const n = alone.length;
  const kinds = [...new Set(alone.map((c) => c.kind))];
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="day"
          className="absolute inset-0 z-40 pointer-events-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: GUIDE_EASE }}
          data-day={phase}
          data-chore={chore?.id}
        >
          {phase === "letter" && chore && (
            // One place for all of them: the next card is there as soon as this one has gone.
            <Said id="letters" label="Your day" brisk reading line={chore.line} sub={chore.sub}>
              <Letter
                key={chore.id}
                accountId={chore.accountId}
                to={chore.contact}
                accountName={chore.accountName}
                draft={chore.draft}
                from={name}
                reasons={chore.reasons}
                source={chore.source}
                no="Not today"
                behind={queue.length}
                arrows
                onAnswer={(yes, draft) => answerChore(yes, draft, address)}
              />
              <p className="guide-note">{address ? `Goes from your Gmail to ${address} once you have been through them all.` : "This is demo data. No email leaves this page."}</p>
            </Said>
          )}
          {phase === "sent" && chore && (
            <Said
              id="round"
              label="Your day"
              brisk
              line={chore.approvedAddress ? `Outreach to ${chore.contact.first}` : arrived ? chore.done.line : `On its way to ${chore.contact.first}.`}
              sub={chore.approvedAddress ? "Activity updates when Gmail accepts the message." : arrived ? chore.done.sub : approved.length > 1 ? `Letter ${countWord(stop + 1)} of ${countWord(approved.length)}.` : undefined}
            >
              {arrived && unit && <p className="guide-branch">{chore.accountName} · {unit} · {chore.contact.name}</p>}
              <Health key={chore.accountId} accountId={chore.accountId} />
              <button className="flight-skip" type="button" onClick={afterDelivery}>
                {stop + 1 < approved.length ? "Next delivery" : "Finish flight"}
              </button>
            </Said>
          )}
          {phase === "trust" && offer && (
            <Said id="trust" label="Your day" reading line={`Want me to handle ${KIND_PLURAL[offer]}?`} sub={`You’ve said yes to the last ${countWord(TRUST_AFTER)}. You’d still see every one, and you can take it back.`}>
              {(landed || reduced) && <Answers yes="Yes, handle them" no="Keep asking me" onYes={() => answerOffer(true)} onNo={() => answerOffer(false)} />}
            </Said>
          )}
          {phase === "receipts" && (
            <Said
              id={`receipts:${alone[0]?.id}`}
              label="Your day"
              reading
              line={`I sent ${countWord(n)} ${n === 1 ? "letter" : kinds.length === 1 ? KIND_PLURAL[kinds[0]] : "letters"} for you.`}
              sub="You asked me to handle these. Here is what went out."
            >
              <Receipts label="Sent without asking" rows={alone.map((c) => ({ id: c.id, accountName: c.accountName, who: c.contact.name, what: WHAT[c.kind], status: "Sent" }))} />
              <Answers yes="Good" no="Ask me first next time" onYes={nextChore} onNo={askAgain} />
            </Said>
          )}
          <div className="movie-controls movie-controls--end" data-awake>
            <GlassKey onClick={endDay} aria-label="Back to the forest">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden>
                <path d="M7 7l10 10M17 7L7 17" />
              </svg>
            </GlassKey>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
