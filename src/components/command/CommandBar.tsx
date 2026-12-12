"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { guided, useGuided } from "@/store/useGuideStore";
import { useExploreStore } from "@/store/useExploreStore";
import { useGenesisStore } from "@/store/useGenesisStore";
import { useUiStore } from "@/store/useUiStore";
import { useAccountViews } from "@/store/selectors";
import { HEALTH_HEX, HEALTH_LABEL } from "@/domain/health";
import { useLiquidGlass } from "../glass/Glass";
import { CompanyLogo } from "../logo/CompanyLogo";
import { useConnectionsUi } from "../Connections";
import { actionEntries, suggestedActions } from "./actions";
import { QUESTIONS, respond, territoryEntries, type Entry } from "./entries";

/**
 * The command bar (⌘K, Ctrl K or /): go to any account, person or deal, ask
 * the territory a question, or do anything a button does. While an answer is
 * picked out its tree steps forward, and a question lights every tree it is
 * about, so the forest answers along with the list. It takes the overview
 * panel's place at the side, not the middle, to keep those trees in sight.
 */

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable);

/** Someone is being led, or the opening is still on white paper: not now. */
const busy = () => guided() || useGenesisStore.getState().running;

export function openCommandBar() {
  if (busy()) return;
  const t = useTerritoryStore.getState();
  if (!t.introDone) t.setIntroDone();
  t.setOnboardingOpen(false);
  useConnectionsUi.getState().setOpen(false);
  useUiStore.setState({ legend: false, command: true });
  // On foot the pointer belongs to the view: hand it back for the list.
  if (document.pointerLockElement) document.exitPointerLock();
}

export function closeCommandBar() {
  useUiStore.setState({ command: false, lit: null });
}

/** Go where an entry points, or do what it says. */
export function choose(e: Entry) {
  const t = useTerritoryStore.getState();
  if (e.kind === "action") return e.run?.();
  if (!e.accountId) return;
  // Already there: only the selection changes, and the camera keeps its place.
  if (t.mode !== "account" || t.activeAccountId !== e.accountId) t.enterAccount(e.accountId);
  else if (e.kind === "account") t.clearSelection();
  if (e.kind === "person" && e.targetId) t.selectProspect(e.targetId);
  if (e.kind === "deal" && e.targetId) t.selectOpportunity(e.targetId);
}

export function CommandBar() {
  const open = useUiStore((s) => s.command);
  const leading = useGuided();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const chord = k === "k" && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
      const slash = k === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target);
      if ((!chord && !slash) || e.repeat) return;
      // The browser has its own use for both.
      e.preventDefault();
      if (useUiStore.getState().command) closeCommandBar();
      else openCommandBar();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (leading) closeCommandBar();
  }, [leading]);

  return open && !leading ? <Bar /> : null;
}

function Bar() {
  const views = useAccountViews();
  const mode = useTerritoryStore((s) => s.mode);
  const isCompact = useTerritoryStore((s) => s.isCompact);
  const isTouch = useTerritoryStore((s) => s.isTouch);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  // Nothing in the forest moves until a choice is being made.
  const [choosing, setChoosing] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useLiquidGlass(panel, { radius: 22, strength: 48, blur: 9, saturate: 1.5, webgl: { frost: 16 } });

  const actions = useMemo(actionEntries, []);
  const found = useMemo(() => territoryEntries(views), [views]);
  const { groups, lit } = useMemo(() => respond(query, views, found, actions, suggestedActions(actions)), [query, views, found, actions]);
  const flat = useMemo(() => groups.flatMap((g) => g.entries), [groups]);
  const current = flat[Math.min(at, flat.length - 1)] as Entry | undefined;

  // Focus as it opens, in the same tap, so a phone brings up its keyboard; hand focus back on the way out.
  useLayoutEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    input.current?.focus({ preventScroll: true });
    return () => {
      if (before?.isConnected && before !== document.body) before.focus({ preventScroll: true });
    };
  }, []);

  // A phone's keyboard covers the page without resizing it: keep the list above it.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const fitTo = () => panel.current?.style.setProperty("--seen", `${Math.round(vv.height + vv.offsetTop)}px`);
    fitTo();
    vv.addEventListener("resize", fitTo);
    vv.addEventListener("scroll", fitTo);
    return () => {
      vv.removeEventListener("resize", fitTo);
      vv.removeEventListener("scroll", fitTo);
    };
  }, []);

  // The forest follows the list.
  const pointed = choosing && mode === "forest" ? (current?.accountId ?? null) : null;
  useEffect(() => {
    useUiStore.getState().setRailHover(pointed);
    useTerritoryStore.getState().setHovered(pointed);
  }, [pointed]);
  useEffect(() => useUiStore.setState({ lit: mode === "forest" ? lit : null }), [lit, mode]);
  useEffect(
    () => () => {
      useUiStore.setState({ railHover: null, lit: null });
      useTerritoryStore.getState().setHovered(null);
    },
    [],
  );

  useEffect(() => {
    if (current) list.current?.querySelector(`[id="${optionId(current)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const type = (q: string) => {
    setQuery(q);
    setAt(0);
    setChoosing(q.trim() !== "");
    list.current?.scrollTo({ top: 0 });
  };
  const take = (e: Entry) => {
    if (e.kind === "question") {
      type(e.title);
      input.current?.focus({ preventScroll: true });
      return;
    }
    closeCommandBar();
    choose(e);
  };
  const move = (by: number) => {
    if (!flat.length) return;
    setAt((i) => (Math.min(i, flat.length - 1) + by + flat.length) % flat.length);
    setChoosing(true);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // Letters typed here are never shortcuts for the forest. The chord that opened the bar still closes it.
    if (!((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) e.stopPropagation();
    // Still composing a word (Japanese, Chinese, Korean): Enter belongs to the keyboard.
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || (e.ctrlKey && e.key === "n")) move(1);
    else if (e.key === "ArrowUp" || (e.ctrlKey && e.key === "p")) move(-1);
    else if (e.key === "Enter") {
      if (current) take(current);
    } else if (e.key === "Escape") {
      // One step back at a time: what was typed, then the bar.
      if (query) type("");
      else closeCommandBar();
    } else if (e.key === "Tab") {
      // The list is reached with the arrows; there is nowhere else to go.
    } else return;
    e.preventDefault();
  };

  let n = -1;
  const answer = groups.find((g) => g.id === "answer");
  return (
    <div className="command" onPointerDown={(e) => e.target === e.currentTarget && closeCommandBar()}>
      <div
        ref={panel}
        className="command__panel glass glass-strong"
        role="dialog"
        aria-modal="true"
        aria-label="Find an account, a person or a deal, or ask a question"
        data-over={`overview sky sheet short ${mode === "account" ? "corner" : ""}`}
        onKeyDown={onKeyDown}
      >
        <div className="command__ask">
          <Glass />
          <input
            ref={input}
            className="command__input"
            value={query}
            onChange={(e) => type(e.target.value)}
            placeholder={isCompact ? "Find anyone, or ask" : "Find anyone, or ask who needs you"}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-list"
            aria-autocomplete="list"
            aria-activedescendant={current ? optionId(current) : undefined}
            aria-label="Find or ask"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
          />
          <button type="button" className="command__esc" onClick={closeCommandBar} aria-label="Close" tabIndex={-1}>
            {isTouch ? "✕" : "esc"}
          </button>
        </div>
        <div ref={list} id="command-list" className="command__list" role="listbox" aria-label="Results">
          {groups.map((g) => (
            <div key={g.id} role="group" aria-label={g.label}>
              <div className="command__head" aria-hidden>
                <span className={g.id === "answer" ? "command__question" : "eyebrow"}>{g.label}</span>
                {g.line && <span className="command__line">{g.line}</span>}
              </div>
              {g.entries.map((e) => {
                n += 1;
                const i = n;
                return (
                  <Row key={e.id} entry={e} on={e === current} onPoint={() => (i !== at || !choosing) && (setAt(i), setChoosing(true))} onTake={() => take(e)} />
                );
              })}
            </div>
          ))}
          {!flat.length && !answer && (
            <div className="command__none">
              <p>Nothing here is called “{query.trim()}”.</p>
              <p>Try a company, a name or a job title, or ask “{QUESTIONS[0].title}”</p>
            </div>
          )}
        </div>
        <p className="sr-only" role="status">
          {query.trim() ? (answer?.line ? `${answer.label} ${answer.line}` : `${flat.length} ${flat.length === 1 ? "result" : "results"}`) : ""}
        </p>
      </div>
    </div>
  );
}

const optionId = (e: Entry) => `command-${e.id}`;

function Row({ entry: e, on, onPoint, onTake }: { entry: Entry; on: boolean; onPoint: () => void; onTake: () => void }) {
  return (
    <div
      id={optionId(e)}
      role="option"
      aria-selected={on}
      aria-label={[e.title, e.band && e.kind === "account" ? HEALTH_LABEL[e.band] : "", e.detail, e.meta].filter(Boolean).join(", ")}
      className="command__row"
      // Moving the pointer chooses; the list sliding under a still one doesn't.
      onPointerMove={(p) => p.pointerType !== "touch" && onPoint()}
      // Keep the caret in the field.
      onMouseDown={(m) => m.preventDefault()}
      onClick={onTake}
    >
      <span className="command__icon" aria-hidden>
        {e.accountName ? (
          <>
            <CompanyLogo name={e.accountName} size={26} />
            {e.band && <i style={{ background: HEALTH_HEX[e.band] }} />}
          </>
        ) : e.kind === "question" ? (
          <span>?</span>
        ) : (
          <span>→</span>
        )}
      </span>
      <span className="command__text">
        <span className="command__title">{e.title}</span>
        {e.detail && <span className="command__detail">{e.detail}</span>}
      </span>
      {e.meta && <span className={`num ${/^(esc|[A-Z])$/.test(e.meta) ? "kbd" : "command__meta"}`}>{e.meta}</span>}
    </div>
  );
}

/** A magnifying glass. */
export function Glass({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden className="flex-none">
      <circle cx="10.5" cy="10.5" r="6.2" />
      <path d="m15.4 15.4 4.6 4.6" />
    </svg>
  );
}

/** The way in for anyone who doesn't know the keys. */
export function CommandButton({ className = "" }: { className?: string }) {
  const open = useUiStore((s) => s.command);
  const isTouch = useTerritoryStore((s) => s.isTouch);
  // Read after mounting: the server doesn't know whose keyboard it is.
  const [chord, setChord] = useState("⌘K");
  useEffect(() => {
    if (!/Mac|iPhone|iPad/.test(navigator.platform)) setChord("Ctrl K");
  }, []);
  const label = "Find anyone, or ask a question";
  return (
    <button
      type="button"
      data-lens
      className={`btn btn-sm btn-pill btn-ghost !text-paper ${className}`}
      onClick={openCommandBar}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-keyshortcuts="Meta+K Control+K /"
      aria-label={label}
      title={isTouch ? label : `${label} (${chord})`}
    >
      <Glass size={16} />
      {!className && !isTouch && <span className="topbar-runtime font-normal opacity-75">{chord}</span>}
    </button>
  );
}
