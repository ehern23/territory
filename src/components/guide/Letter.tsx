"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { editDraft, letterText, type Contact, type Draft } from "@/domain/letter";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useIntelStore } from "@/store/useIntelStore";
import { playTap } from "@/audio/sound";
import { GlassKey } from "./GlassKey";
import { GUIDE_EASE } from "./motion";

/** How far a card has to be thrown (px) to count as an answer. */
const THROW = 110;
/** Where it goes when it has been. */
const GONE = 560;

/**
 * A letter, ready to go, as a card. Thrown right (or the heart) it is sealed
 * and sent; thrown left (or the cross) it stays. The words can be changed by
 * clicking them, the phrases that rest on a fact are underlined, and the
 * reasons are behind the question mark.
 */
export function Letter({
  to,
  accountName,
  accountId,
  draft: written,
  from,
  reasons,
  source,
  yes = "Send it",
  no = "Not now",
  behind = 0,
  arrows = false,
  onAnswer,
}: {
  to: Contact;
  accountName: string;
  accountId: string;
  draft: Draft;
  /** The seller's first name, for the sign-off. */
  from: string;
  reasons: string[];
  /** Where the news was read, when it came from the web. */
  source?: { url: string; label: string };
  /** What the two answers are called, for a screen reader and on hover. */
  yes?: string;
  no?: string;
  /** How many more are waiting under this one. */
  behind?: number;
  /** The arrow keys answer too (where they are not already in use). */
  arrows?: boolean;
  onAnswer: (yes: boolean, draft: Draft) => void;
}) {
  const [draft, setDraft] = useState(written);
  const [editing, setEditing] = useState<{ subject: string; text: string; caret: number; field: "subject" | "text" } | null>(null);
  const branch = useTerritoryStore(s => s.businessUnitsById[to.unitId]?.name);
  const feed = useIntelStore(s => s.byAccount[accountId]);
  const service = useIntelStore(s => s.source);
  const unavailable = service === "static" || service === "demo" || feed?.status === "failed";
  const [why, setWhy] = useState(false);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [moving, setMoving] = useState(false);
  const reasonsEl = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const reduce = useReducedMotion() ?? false;

  const x = useMotionValue(0);
  const rotate = useTransform(x, [-GONE, 0, GONE], [-13, 0, 13]);
  const sealed = useTransform(x, [24, THROW], [0, 1]);
  const sealScale = useTransform(x, [24, THROW], [1.7, 1]);
  const kept = useTransform(x, [-THROW, -24], [1, 0]);

  const text = letterText(draft, to.first, from);
  const finish = () => {
    if (!editing) return draft;
    const next = editDraft(written, to.first, from, editing);
    setDraft(next);
    setEditing(null);
    return next;
  };
  const decide = (yes: boolean) => {
    if (answer !== null) return;
    const final = finish();
    setAnswer(yes);
    playTap();
    const way = yes ? 1 : -1;
    const done = () => onAnswer(yes, final);
    if (reduce) return void setTimeout(done, 60);
    // Pressed rather than thrown: it leans that way first, so the mark lands before it goes.
    const lean = Math.abs(x.get()) < THROW;
    animate(x, lean ? [x.get(), way * THROW, way * GONE] : way * GONE, {
      duration: lean ? 0.52 : 0.3,
      ...(lean ? { times: [0, 0.4, 1], ease: ["easeOut", "easeIn"] as const } : { ease: "easeOut" as const }),
      onComplete: done,
    });
  };

  const latest = useRef(decide);
  latest.current = decide;
  const busy = editing !== null;
  useEffect(() => {
    if (!arrows || busy) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      e.preventDefault();
      latest.current(e.key === "ArrowRight");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [arrows, busy]);

  const edit = (field: "subject" | "text", caret: number) => answer === null && setEditing({ subject: draft.subject, text, caret, field });
  const gone = answer !== null;
  const facts = draft.facts.filter((f) => text.includes(f.phrase));
  let at = 0;

  return (
    <>
      {/* On a short screen this part scrolls; the answers below it never leave. */}
      <div className="guide-plate" data-moving={moving || gone || undefined}>
        <div className="guide-deck" data-behind={Math.min(2, behind) || undefined}>
          <motion.article
            className="guide-letter"
            data-editing={busy || undefined}
            style={{ x, rotate: reduce ? 0 : rotate }}
            drag={gone || busy ? false : "x"}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.95}
            dragDirectionLock
            onPointerDown={() => (dragged.current = false)}
            onDragStart={() => {
              dragged.current = true;
              setMoving(true);
            }}
            onDragEnd={(_, { offset, velocity }) => {
              setMoving(false);
              const thrown = offset.x + velocity.x * 0.14;
              if (Math.abs(thrown) > THROW) decide(thrown > 0);
            }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.965 }}
            animate={gone ? { opacity: 0 } : { opacity: 1, y: 0, scale: 1 }}
            transition={gone ? { duration: reduce ? 0.05 : 0.2, delay: reduce ? 0 : 0.3 } : { duration: reduce ? 0.15 : 0.34, ease: GUIDE_EASE }}
          >
            <header>
              <span>To</span>
              <b>
                {to.name}
                <small>
                  {to.title}, {accountName}
                </small>
              </b>
              <button type="button" className="guide-edit" onPointerDown={(e) => e.stopPropagation()} onClick={() => (busy ? finish() : edit("text", text.length))}>
                {busy ? "Done" : "Edit"}
              </button>
            </header>
            {editing ? (
              <Editor value={editing} onChange={setEditing} onDone={finish} />
            ) : (
              <>
                <h3 onClick={(e) => !dragged.current && edit("subject", caretIn(e, e.currentTarget))}>{draft.subject}</h3>
                <div className="guide-body">
                  {text.split(/\n{2,}/).map((p, i) => {
                    const start = text.indexOf(p, at);
                    at = start + p.length;
                    return (
                      <p key={i} onClick={(e) => !dragged.current && edit("text", start + caretIn(e, e.currentTarget))}>
                        {marked(p, draft)}
                      </p>
                    );
                  })}
                </div>
              </>
            )}
            <motion.i className="guide-seal" aria-hidden style={reduce ? { opacity: answer === true ? 1 : 0 } : { opacity: sealed, scale: sealScale }}>
              <Heart />
            </motion.i>
            <motion.i className="guide-kept" aria-hidden style={{ opacity: reduce ? (answer === false ? 1 : 0) : kept }}>
              <Cross />
            </motion.i>
          </motion.article>
        </div>
        <AnimatePresence initial={false}>
          {why && !gone && (
            <motion.div
              className="guide-why"
              ref={reasonsEl}
              // On a short screen the reasons open below the fold: bring them up.
              onAnimationComplete={() => why && reasonsEl.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" })}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: GUIDE_EASE }}
            >
              <div className="guide-origin">
                <strong>{to.name}{branch && ` · ${branch}`}</strong>
                <span>{source ? (feed?.cached ? "Cached web source" : "Web source") : "Demo account history"}
                  {unavailable && !source && " · Live research unavailable"}</span>
              </div>
              <ul>
                {reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              {source && (
                <a href={source.url} target="_blank" rel="noopener noreferrer">
                  Read it at {source.label}
                </a>
              )}
              {to.cares && <p className="guide-hypothesis">Seller hypothesis · {to.cares}</p>}
              <dl>
                {facts.map((f) => (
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
      <div className="guide-keys" data-busy={gone || undefined}>
        <GlassKey big onClick={() => decide(false)} aria-label={no} title={no}>
          <Cross />
        </GlassKey>
        <HeartKey label={yes} onClick={() => decide(true)} />
        <GlassKey onClick={() => setWhy((v) => !v)} aria-expanded={why} aria-label={`Why ${to.first}?`} title={`Why ${to.first}?`}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M8.4 8.9a3.7 3.7 0 1 1 5.5 3.3c-1.2.7-1.9 1.3-1.9 2.6" />
            <path d="M12 18.9v.1" strokeWidth="2.7" />
          </svg>
        </GlassKey>
      </div>
    </>
  );
}

const Heart = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M12 20.4S3.6 15.6 3.6 9.5A4.6 4.6 0 0 1 12 6.9a4.6 4.6 0 0 1 8.4 2.6c0 6.1-8.4 10.9-8.4 10.9z" />
  </svg>
);
const Cross = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden>
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </svg>
);

/** The yes. It takes the focus, so Enter is enough. */
function HeartKey({ label, onClick }: { label: string; onClick: () => void }) {
  const el = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = setTimeout(() => el.current?.focus({ preventScroll: true }), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <button ref={el} type="button" className="guide-heart" onClick={onClick} aria-label={label} title={label}>
      <Heart />
    </button>
  );
}

type Editing = { subject: string; text: string; caret: number; field: "subject" | "text" };

/** The same paper, with a pen in hand: the words stay where they were. */
function Editor({ value, onChange, onDone }: { value: Editing; onChange: (v: Editing) => void; onDone: () => void }) {
  const subject = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const start = useRef(value);
  useEffect(() => {
    const el = start.current.field === "subject" ? subject.current : body.current;
    el?.focus({ preventScroll: true });
    el?.setSelectionRange(start.current.caret, start.current.caret);
  }, []);
  // As tall as what is in it, so it never scrolls inside the card.
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    el.style.height = "0";
    el.style.height = `${el.scrollHeight}px`;
  }, [value.text]);
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key !== "Escape" && !(e.key === "Enter" && (e.metaKey || e.ctrlKey || e.currentTarget === subject.current))) return;
    // Escape puts the pen down; it doesn't leave the day.
    e.stopPropagation();
    e.nativeEvent.stopImmediatePropagation();
    e.preventDefault();
    onDone();
  };
  return (
    <>
      <input ref={subject} className="guide-subject" aria-label="Subject" value={value.subject} maxLength={160} onChange={(e) => onChange({ ...value, subject: e.target.value })} onKeyDown={onKeyDown} />
      <textarea ref={body} className="guide-body" aria-label="Letter" value={value.text} maxLength={4000} rows={1} onChange={(e) => onChange({ ...value, text: e.target.value })} onKeyDown={onKeyDown} />
    </>
  );
}

/** How many characters into `el` a click landed. */
function caretIn(e: ReactMouseEvent, el: HTMLElement): number {
  const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  const pos = doc.caretPositionFromPoint?.(e.clientX, e.clientY);
  const hit = pos ? { node: pos.offsetNode, offset: pos.offset } : null;
  const old = hit ? null : document.caretRangeFromPoint?.(e.clientX, e.clientY);
  const node = hit?.node ?? old?.startContainer;
  if (!node || !el.contains(node)) return el.textContent?.length ?? 0;
  const range = document.createRange();
  range.setStart(el, 0);
  range.setEnd(node, hit?.offset ?? old!.startOffset);
  return range.toString().length;
}

function marked(text: string, draft: Draft): ReactNode {
  const hit = draft.facts
    .map((f) => ({ ...f, at: text.indexOf(f.phrase) }))
    .filter((f) => f.at >= 0)
    .sort((a, b) => a.at - b.at);
  const out: ReactNode[] = [];
  let from = 0;
  for (const f of hit) {
    if (f.at < from) continue;
    out.push(
      text.slice(from, f.at),
      <mark key={f.phrase} title={f.source}>
        {f.phrase}
      </mark>,
    );
    from = f.at + f.phrase.length;
  }
  out.push(text.slice(from));
  return out;
}

/** One answer that moves things on, one that does not, and nothing else to weigh up. The first takes the focus, so Enter is enough. */
export function Answers({ yes, no, onYes, onNo, busy = false, children }: { yes: string; no: string; onYes: () => void; onNo: () => void; busy?: boolean; children?: ReactNode }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = setTimeout(() => first.current?.focus({ preventScroll: true }), 700);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="guide-answers" data-busy={busy || undefined}>
      <button ref={first} type="button" className="guide-yes" onClick={onYes}>
        {yes}
      </button>
      <button type="button" className="guide-quiet" onClick={onNo}>
        {no}
      </button>
      {children}
    </div>
  );
}
