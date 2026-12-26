"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { PracticeRun } from "./PracticeRun";
import { useGuided } from "@/store/useGuideStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useUiStore } from "@/store/useUiStore";
import { answerProposal, forgetEverything, markReviewed, recordOutcome, takeBack, useLearningStore } from "@/store/useLearningStore";
import { ENOUGH, judge, learner, notes, propose, results, settled, START, unheard, type Change, type Learning as Log, type Outcome, type Proposal, type Row, type Suggestion } from "@/domain/learning";
import type { ChoreKind } from "@/domain/day";

const WHAT: Record<ChoreKind, string> = { "follow-up": "Follow-up", meeting: "Meeting request", hello: "Introduction", news: "Note about the news" };
const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

/**
 * The weekly review: say who wrote back, consider one change, and see how the
 * earlier ones went. Nothing changes until the seller says so, and everything
 * can be taken back.
 */
export function Learning() {
  const guided = useGuided();
  const open = useUiStore((s) => s.learning) && !guided;
  const ref = useRef<HTMLDivElement>(null);
  const close = () => useUiStore.getState().setLearning(false);

  // Closing it is what counts as having looked.
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      markReviewed();
      back?.focus?.({ preventScroll: true });
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="learning"
          className="absolute inset-0 z-50 flex items-start justify-center pt-[72px] px-3 sm:px-4 pointer-events-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div
            ref={ref}
            tabIndex={-1}
            className="learning-plate pointer-events-auto w-[min(560px,100%)] max-h-[calc(100dvh-96px)] overflow-y-auto overflow-x-hidden p-4 sm:p-5 flex flex-col gap-5 outline-none"
            data-over="foot side"
            role="dialog"
            aria-label="What I’ve learned"
          >
            <Review onClose={close} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Review({ onClose }: { onClose: () => void }) {
  const raw = useLearningStore((s) => s.log);
  const kept = useLearningStore((s) => s.kept);
  const journal = useTerritoryStore((s) => s.journal);
  const log = useMemo(() => settled(raw, journal), [raw, journal]);
  const now = Date.now();
  const proposal = propose(log, now);
  const waiting = unheard(log, now);
  const seen = results(log);

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="eyebrow">What I’ve learned</span>
          <p className="text-[12.5px] text-paper-60 mt-1 leading-relaxed">
            I remember what I suggest and what came of it, and offer one change at a time. Nothing changes unless you say so.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm -mr-2" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>

      {proposal && <ProposalCard key={proposal.key} proposal={proposal} />}
      {waiting.length > 0 && <Unheard rows={waiting} />}
      {!proposal && <Progress log={log} heard={seen.heard} waiting={waiting.length} />}
      {seen.heard > 0 && (
        <Part title="What gets answered">
          <Table caption="Letters answered, by kind" rows={seen.kinds.filter((r) => r.n)} />
          {seen.openings.some((r) => r.n) && <Table caption="Follow-ups, by what they offer" rows={seen.openings.filter((r) => r.n)} />}
        </Part>
      )}
      {log.changes.length > 0 && <Changes log={log} />}

      <Part title="Practice run">
        <PracticeRun />
      </Part>

      <Foot log={log} kept={kept} />
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="text-[13px] font-medium">{title}</h3>
      {children}
    </section>
  );
}

function ProposalCard({ proposal: p }: { proposal: Proposal }) {
  const e = p.evidence;
  return (
    <section className="surface-quiet p-4 flex flex-col gap-2.5" style={{ borderColor: "rgba(233,199,123,0.32)" }} data-proposal={p.key}>
      <span className="eyebrow" style={{ color: "var(--color-accent)" }}>
        One change to consider
      </span>
      <h3 className="text-[16px] font-semibold leading-snug">{p.title}</h3>
      <p className="text-[13px] text-paper-80 leading-relaxed">{p.why}</p>
      {e && (
        <p className="text-[12.5px] text-paper-60 leading-relaxed">
          That is {e.a.worked} of {e.a.n}, against {e.b.worked} of {e.b.n}. I found it in your older letters and it held in the newest ones: {e.newA.worked} of {e.newA.n}, against {e.newB.worked} of {e.newB.n}.
          I expect about {Math.max(1, Math.round(p.expected))} more {Math.round(p.expected) <= 1 ? "answer" : "answers"} in every 100 of these letters, and I’ll check.
        </p>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" className="btn btn-accent" onClick={() => answerProposal(p, true)}>
          {p.undoes ? "Take it back" : "Try it"}
        </button>
        <button type="button" className="btn" onClick={() => answerProposal(p, false)}>
          {p.undoes ? "Keep it anyway" : "No, leave it"}
        </button>
      </div>
    </section>
  );
}

const SHOWN = 6;

function Unheard({ rows }: { rows: Suggestion[] }) {
  const people = useTerritoryStore((s) => s.prospectsById);
  const accounts = useTerritoryStore((s) => s.accounts);
  const shown = rows.slice(0, SHOWN);
  const say = (s: Suggestion, o: Outcome) => recordOutcome([s.id], o);
  return (
    <Part title="Did anyone write back?">
      <ul className="flex flex-col gap-2">
        {shown.map((s) => {
          const who = people[s.person]?.name ?? "Someone";
          return (
            <li key={s.id} className="surface-quiet px-3 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <span className="min-w-0 flex-1 basis-[150px]">
                <span className="block text-[13px] font-medium truncate">{who}</span>
                <span className="block text-[11.5px] text-paper-60 truncate">
                  {WHAT[s.kind]} · {accounts.find((a) => a.id === s.account)?.name} · {day.format(s.at)}
                </span>
              </span>
              <span className="flex gap-1.5">
                {(
                  [
                    ["reply", "Replied"],
                    ["meeting", "Meeting"],
                    ["none", "No"],
                  ] as const
                ).map(([o, label]) => (
                  <button key={o} type="button" className="btn btn-sm !min-h-[36px]" aria-label={`${who}: ${label}`} onClick={() => say(s, o)}>
                    {label}
                  </button>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {shown.length > 1 && (
          <button type="button" className="btn btn-sm !min-h-[36px]" onClick={() => recordOutcome(shown.map((s) => s.id), "none")}>
            None of these {shown.length}
          </button>
        )}
        {rows.length > SHOWN && <span className="text-[11.5px] text-paper-60">{rows.length - SHOWN} more after these</span>}
      </div>
    </Part>
  );
}

/** Why there is nothing to suggest, so silence isn't mistaken for a fault. */
function Progress({ log, heard, waiting }: { log: Log; heard: number; waiting: number }) {
  const checking = log.changes.filter((c) => !c.undone).map((c) => ({ c, j: judge(c, log) })).find(({ c, j }) => c.lever !== "habit" && j.verdict === "watching");
  const text = !log.suggestions.length
    ? "Nothing yet. Answer a few letters under Actions, then come back on Friday and tell me who replied."
    : checking
      ? `I’m still checking one change (${checking.c.title}). ${checking.j.results} ${checking.j.results === 1 ? "result" : "results"} so far. I won’t suggest another like it until I know.`
      : heard
        ? `Nothing I’m sure of yet. I have ${heard} ${heard === 1 ? "result" : "results"}, and need at least ${ENOUGH} of each kind I compare.`
        : waiting
          ? "Tell me what came of these and I’ll start looking for patterns."
          : "I have your answers, but no results yet. I’ll ask who wrote back tomorrow.";
  return <p className="surface-quiet p-3.5 text-[13px] text-paper-80 leading-relaxed">{text}</p>;
}

function Table({ caption, rows }: { caption: string; rows: Row[] }) {
  return (
    <table className="w-full text-[12.5px]">
      <caption className="text-left text-[11.5px] text-paper-60 pb-1">{caption}</caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className="border-t border-line">
            <th scope="row" className="text-left font-normal py-1.5 pr-3">
              {r.label}
            </th>
            <td className="num text-right py-1.5 whitespace-nowrap">
              {r.worked} of {r.n}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function status(c: Change, log: Log): string {
  if (c.undone) return "Taken back";
  const j = judge(c, log);
  if (j.verdict === "helped") return "It helped";
  if (j.verdict === "didnt") return "It didn’t help";
  return j.results < j.needed ? `Checking: ${j.results} of ${j.needed} results` : `Checking: ${j.results} results, not clear yet`;
}

function Changes({ log }: { log: Log }) {
  const self = learner(log);
  const n = self.helped + self.didnt;
  const bar = (v: number) => `${(100 * v).toFixed(1)}%`;
  return (
    <Part title="Changes so far">
      <ul className="flex flex-col gap-2">
        {[...log.changes].reverse().map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 text-[13px]">
            <span className={`min-w-0 ${c.undone ? "text-paper-60" : ""}`}>
              {c.title}
              <span className="block text-[11.5px] text-paper-60">
                {day.format(c.at)} · {status(c, log)}
              </span>
            </span>
            {!c.undone && (
              <button type="button" className="btn btn-sm !min-h-[36px] flex-none" onClick={() => takeBack(c.id)} aria-label={`Take back: ${c.title}`}>
                Take back
              </button>
            )}
          </li>
        ))}
      </ul>
      {n > 0 && (
        <p className="text-[12.5px] text-paper-60 leading-relaxed">
          {self.helped} of the {n} I’ve been able to check helped.{" "}
          {self.bar === START ? "" : self.bar > START ? `So I’m stricter with myself: I now want to be ${bar(self.bar)} sure before I suggest one, up from ${bar(START)}.` : `So I’ll speak up a little sooner: at ${bar(self.bar)} sure, down from ${bar(START)}.`}
        </p>
      )}
    </Part>
  );
}

function Foot({ log, kept }: { log: Log; kept: "browser" | "visit" }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const [sure, setSure] = useState(false);
  const copy = () =>
    navigator.clipboard
      .writeText(notes(log))
      .then(() => setCopied("yes"))
      .catch(() => setCopied("no"));
  return (
    <div className="flex flex-col gap-2.5 border-t border-line pt-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-sm !min-h-[36px]" onClick={copy}>
          {copied === "yes" ? "Copied" : copied === "no" ? "Couldn’t copy" : "Copy notes for a developer"}
        </button>
        {log.suggestions.length + log.changes.length > 0 &&
          (sure ? (
            <>
              <button
                type="button"
                className="btn btn-sm !min-h-[36px]"
                onClick={() => {
                  forgetEverything();
                  setSure(false);
                }}
              >
                Yes, forget it all
              </button>
              <button type="button" className="btn btn-ghost btn-sm !min-h-[36px]" onClick={() => setSure(false)}>
                Keep it
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-ghost btn-sm !min-h-[36px]" onClick={() => setSure(true)}>
              Forget everything
            </button>
          ))}
      </div>
      <p className="text-[11.5px] text-paper-60 leading-relaxed">
        {kept === "browser" ? "Kept only in this browser." : "Kept for this visit only."} I store who a letter was for, when, and what came of it, never its words. The people and accounts here are fictional demo data.
      </p>
    </div>
  );
}
