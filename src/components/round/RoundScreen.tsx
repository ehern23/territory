"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useRoundStore } from "@/store/useRoundStore";
import { useGenesisStore } from "@/store/useGenesisStore";
import { useSkyStore } from "@/store/useSkyStore";
import { useSoundStore } from "@/audio/sound";
import { formatMoney } from "@/domain/commercial";
import type { RoundDraft, RoundPlan } from "@/domain/round";
import { CountUp } from "../CountUp";
import { CompanyLogo } from "../logo/CompanyLogo";
import { ROUND_BEATS, ROUND_ORDER, answerLetter, answerTrust, dawnHour, endRound, nextBeat, startRound } from "./script";

/**
 * The morning round's screen: the forest, one line in Territory's own voice,
 * and at most one thing to answer. It is also the round's clock: it counts
 * each beat, fires its cue, turns the sky while days pass, and moves on.
 *
 * Space or → carries on from a beat that is only talking; Esc leaves.
 */

const EASE = [0.2, 0.8, 0.2, 1] as const;
const STATIC_BUILD = process.env.NEXT_PUBLIC_TERRITORY_STATIC === "1";

export function RoundScreen() {
  const active = useRoundStore((s) => s.active);
  return <AnimatePresence>{active && <Round key="round" />}</AnimatePresence>;
}

function Round() {
  const round = useRoundStore();
  const name = useTerritoryStore((s) => s.viewerName);
  const raised = useGenesisStore((s) => s.curtainUp);
  const reduce = useReducedMotion() ?? false;
  const { plan, beat: beatId, visit } = round;
  const beat = ROUND_BEATS[beatId];
  useRoundClock(raised, reduce);
  useClaudeDraft();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") return endRound();
      if (e.target instanceof HTMLElement && e.target.tagName === "BUTTON" && e.key === " ") return;
      if ((e.key === " " || e.key === "ArrowRight") && ROUND_BEATS[useRoundStore.getState().beat].seconds) {
        e.preventDefault();
        nextBeat();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!plan) return null;
  const said = beat.say(plan, { name, approved: !!round.approved, trusted: !!round.trusted });
  const timed = beat.seconds !== undefined;

  return (
    <motion.div
      className="round"
      data-round-beat={beatId}
      initial={{ opacity: 0 }}
      animate={{ opacity: raised ? 1 : 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduce ? 0.01 : 0.8 }}
    >
      <div className="round__shade" aria-hidden />
      <header className="round__top">
        <span className="round__mark">Territory</span>
        <div className="round__tools">
          <SoundButton />
          <button type="button" className="round__quiet" onClick={endRound}>
            {beatId === "tended" ? "Close" : "Skip"}
          </button>
        </div>
      </header>

      <section className="round__words" role="region" aria-label="Morning round">
        <p className="round__day">
          <b>Day {round.day}</b>
          {!beat.days && <span> · Monday</span>}
        </p>
        <div className="round__said" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${beatId}:${visit}`}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, filter: "blur(6px)" }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reduce ? 0.12 : 0.6, ease: EASE }}
            >
              <h2 className="round__line">{said.line}</h2>
              {said.sub && <p className="round__sub">{said.sub}</p>}
              {beatId === "plate" && round.draft && <Letter plan={plan} draft={round.draft} name={name} />}
              {beatId === "ask" && <Ask />}
              {beatId === "done" && <Receipts plan={plan} />}
              {beatId === "rise" && <Quarter plan={plan} booked={round.booked} />}
              {beatId === "human" && <Briefing plan={plan} />}
              {beatId === "tended" && (
                <div className="round__answers">
                  <button type="button" className="round__yes" onClick={endRound}>
                    Walk the forest
                  </button>
                  <button type="button" className="round__quiet" onClick={() => startRound()}>
                    Again
                  </button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        {timed && (
          <button type="button" className="round__on" onClick={nextBeat} aria-label="Continue">
            <span key={visit} style={{ animationDuration: `${beat.seconds}s` }} data-still={reduce || undefined} />
            Continue
          </button>
        )}
      </section>
      <p className="round__note">A story told on demo data. People and dollars are fictional, and no email leaves this page.</p>
    </motion.div>
  );
}

/** Counts the beat on screen, fires its cue, and turns the sky while days pass. */
function useRoundClock(raised: boolean, reduce: boolean) {
  useEffect(() => {
    if (!raised) return;
    let raf = 0;
    let before = performance.now();
    let visit = -1;
    let t = 0;
    let fired = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      // A tab left in the background resumes where it was.
      const dt = Math.min(0.25, (now - before) / 1000);
      before = now;
      const r = useRoundStore.getState();
      if (!r.active || !r.plan) return;
      if (r.visit !== visit) {
        visit = r.visit;
        t = 0;
        fired = false;
      }
      const beat = ROUND_BEATS[r.beat];
      t += dt;
      if (beat.cue && !fired && t >= (reduce ? 0 : beat.cue.at)) {
        fired = true;
        beat.cue.run(r.plan);
      }
      if (beat.days && beat.seconds) {
        // One sweep of the sky, dawn to dawn, however many days it stands for: a
        // flicker of day and night would be both ugly and unsafe to watch.
        const k = Math.min(1, t / (beat.seconds - 0.5));
        const e = k * k * (3 - 2 * k);
        const day = Math.round(beat.days[0] + (beat.days[1] - beat.days[0]) * (reduce ? 1 : e));
        if (day !== r.day) r.set({ day });
        if (!reduce) useSkyStore.setState({ timeMode: "manual", manualHours: (dawnHour() + 24 * e) % 24 });
      }
      // With reduced motion nothing moves on by itself: Continue does.
      if (beat.seconds && !reduce && t >= beat.seconds) {
        if (beat.days) {
          r.set({ day: beat.days[1] });
          useSkyStore.setState({ manualHours: dawnHour() });
        }
        nextBeat();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [raised, reduce]);

  // Carrying on early still lands on the right day.
  const beat = useRoundStore((s) => s.beat);
  const plan = useRoundStore((s) => s.plan);
  useEffect(() => {
    if (!plan) return;
    const at = ROUND_ORDER.indexOf(beat);
    const passed = ROUND_ORDER.slice(0, at).flatMap((id) => ROUND_BEATS[id].days?.[1] ?? []);
    const day = passed.length ? Math.max(...passed) : 1;
    const r = useRoundStore.getState();
    if (!ROUND_BEATS[beat].days && r.day !== day) {
      r.set({ day });
      useSkyStore.setState({ manualHours: dawnHour() });
    }
  }, [beat, plan]);
}

/** Ask Claude for the letter while the opening plays; the built-in one stands until it arrives. */
function useClaudeDraft() {
  const seller = useTerritoryStore((s) => s.profile.id);
  const source = useTerritoryStore((s) => s.profile.source);
  useEffect(() => {
    if (STATIC_BUILD || useRoundStore.getState().draft?.by === "claude") return;
    if (source === "researched") return;
    const stop = new AbortController();
    fetch("/api/followup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ seller }),
      signal: stop.signal,
    })
      .then((r) => (r.ok ? (r.json() as Promise<RoundDraft>) : null))
      .then((draft) => {
        const r = useRoundStore.getState();
        // Never swap a letter someone may already be reading.
        if (draft && r.active && (r.beat === "monday" || r.beat === "lead")) r.set({ draft });
      })
      .catch(() => {});
    return () => stop.abort();
  }, [seller, source]);
}

/** The letter, with every phrase that rests on a fact underlined. */
function Letter({ plan, draft, name }: { plan: RoundPlan; draft: RoundDraft; name: string }) {
  const [why, setWhy] = useState(false);
  const reasonsEl = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion() ?? false;
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = setTimeout(() => yes.current?.focus({ preventScroll: true }), 900);
    return () => clearTimeout(t);
  }, []);
  const { contact, reasons } = plan.rescue;
  return (
    <>
      {/* On a short screen this part scrolls; the answers below it never leave. */}
      <div className="round-plate">
        <article className="round-letter">
          <header>
            <span>To</span>
            <b>
              {contact.name}
              <small>
                {contact.title}, {plan.rescue.accountName}
              </small>
            </b>
          </header>
          <h3>{draft.subject}</h3>
          <p>Hi {contact.first},</p>
          {draft.paragraphs.map((p, i) => (
            <p key={i}>{marked(p, draft)}</p>
          ))}
          {name && <p>{name}</p>}
          <footer>{draft.by === "claude" ? "Written by Claude for this account" : "Example letter"}</footer>
        </article>
        <AnimatePresence initial={false}>
          {why && (
            <motion.div
              className="round-why"
              ref={reasonsEl}
              // On a short screen the reasons open below the fold: bring them up.
              onAnimationComplete={() => why && reasonsEl.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" })}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE }}
            >
              <ul>
                {reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <dl>
                {draft.facts.map((f) => (
                  <div key={f.phrase}>
                    <dt>{f.phrase}</dt>
                    <dd>{f.source}</dd>
                  </div>
                ))}
              </dl>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="round__answers">
        <button ref={yes} type="button" className="round__yes" onClick={() => answerLetter(true)}>
          Approve
        </button>
        <button type="button" className="round__quiet" onClick={() => answerLetter(false)}>
          Not today
        </button>
        <button type="button" className="round__quiet" aria-expanded={why} onClick={() => setWhy((v) => !v)}>
          Why this one?
        </button>
      </div>
    </>
  );
}

function marked(text: string, draft: RoundDraft): ReactNode {
  const hit = draft.facts
    .map((f) => ({ ...f, at: text.indexOf(f.phrase) }))
    .filter((f) => f.at >= 0)
    .sort((a, b) => a.at - b.at);
  const out: ReactNode[] = [];
  let from = 0;
  for (const f of hit) {
    if (f.at < from) continue;
    out.push(text.slice(from, f.at), <mark key={f.phrase} title={f.source}>{f.phrase}</mark>);
    from = f.at + f.phrase.length;
  }
  out.push(text.slice(from));
  return out;
}

function Ask() {
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = setTimeout(() => yes.current?.focus({ preventScroll: true }), 900);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      <div className="round__answers">
        <button ref={yes} type="button" className="round__yes" onClick={() => answerTrust(true)}>
          Yes, handle them
        </button>
        <button type="button" className="round__quiet" onClick={() => answerTrust(false)}>
          Keep asking me
        </button>
      </div>
      <p className="round__always">Always yours: pricing, contracts, and first hellos to executives. Take it back any time.</p>
    </>
  );
}

function Receipts({ plan }: { plan: RoundPlan }) {
  return (
    <ul className="round-receipts" aria-label="What was sent">
      {plan.sent.map((s, i) => (
        <motion.li key={s.accountId} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.22, duration: 0.4, ease: EASE }}>
          <CompanyLogo name={s.accountName} size={26} />
          <span>
            <b>{s.contact.name}</b>
            <small>
              {s.accountName} · day {s.day}
            </small>
          </span>
          <em data-replied={s.replied || undefined}>{s.replied ? "Replied" : "Sent"}</em>
        </motion.li>
      ))}
    </ul>
  );
}

function Quarter({ plan, booked }: { plan: RoundPlan; booked: number }) {
  const { target, before } = plan.quota;
  // Opens on where the quarter stood, then counts up as the water does.
  const value = Math.max(before, booked * target);
  return (
    <p className="round-quarter">
      <CountUp value={value} format={(n) => formatMoney(n)} />
      <span> of {formatMoney(target)}</span>
    </p>
  );
}

function Briefing({ plan }: { plan: RoundPlan }) {
  const { contact, dealName, nextStep } = plan.rescue;
  return (
    <>
      <dl className="round-brief">
        <div>
          <dt>Who</dt>
          <dd>
            {contact.name}, {contact.title}
          </dd>
        </div>
        <div>
          <dt>What matters to {contact.first}</dt>
          <dd>{contact.cares}</dd>
        </div>
        <div>
          <dt>Where you left off</dt>
          <dd>{dealName}</dd>
        </div>
        {nextStep && (
          <div>
            <dt>Your way in</dt>
            <dd>{nextStep}</dd>
          </div>
        )}
      </dl>
      <div className="round__answers">
        <button type="button" className="round__yes" onClick={nextBeat}>
          I’ll be there
        </button>
      </div>
    </>
  );
}

function SoundButton() {
  const on = useSoundStore((s) => s.on);
  const toggle = useSoundStore((s) => s.toggle);
  return (
    <button type="button" className="round__quiet" onClick={toggle} aria-pressed={on} aria-label={on ? "Turn sound off" : "Turn sound on"}>
      {on ? "Sound on" : "Sound off"}
    </button>
  );
}
