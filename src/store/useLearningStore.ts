import { create } from "zustand";
import type { Chore } from "@/domain/day";
import type { Draft } from "@/domain/letter";
import { localDate } from "@/domain/history";
import { accept, decline, LEARNING_LIMIT, learningSchema, NO_LEARNING, propose, readEdit, rulesOf, settled, unheard, type Learning, type Outcome, type Proposal } from "@/domain/learning";
import type { Rules } from "@/domain/rules";
import { historyKey } from "./sellerHistory";
import { useTerritoryStore } from "./useTerritoryStore";

/**
 * What Territory has learned with this seller, kept in this browser beside the
 * activity journal and under the same roster, so one company's results never
 * teach another's. People and accounts are roster IDs; no address or word from a
 * letter is stored.
 */

type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem">;

interface LearningStore {
  log: Learning;
  /** "visit" when it can't be saved: a shared preview, blocked storage, or a log this version can't read. */
  kept: "browser" | "visit";
}

export const useLearningStore = create<LearningStore>(() => ({ log: NO_LEARNING, kept: "visit" }));

let key: string | null = null;
let storage: () => StoragePort = () => window.localStorage;

const T = () => useTerritoryStore.getState();
const log = () => useLearningStore.getState().log;

function read(): Learning | "unreadable" {
  const raw = key && storage().getItem(key);
  if (!raw) return NO_LEARNING;
  try {
    return learningSchema.parse(JSON.parse(raw));
  } catch {
    return "unreadable";
  }
}

/** Every change goes through here: read what is saved (another tab may have added to it), change it, save it. */
function update(change: (log: Learning) => Learning) {
  let kept = useLearningStore.getState().kept;
  let base = log();
  if (kept === "browser") {
    try {
      const saved = read();
      if (saved === "unreadable") kept = "visit";
      else base = saved;
    } catch {
      kept = "visit";
    }
  }
  const next = change(base);
  if (kept === "browser" && key) {
    try {
      storage().setItem(key, JSON.stringify(next));
    } catch {
      kept = "visit";
    }
  }
  useLearningStore.setState({ log: next, kept });
}

/** Load this territory's log, and follow the seller from one territory to the next. */
export function attachLearning(preview: boolean, port: () => StoragePort = () => window.localStorage) {
  storage = port;
  const load = () => {
    key = preview ? null : historyKey(T()).replace("territory.history.v1:", "territory.learning.v1:");
    let saved: Learning | "unreadable" = "unreadable";
    try {
      if (key) saved = read();
    } catch {
      // Storage is blocked: it learns for this visit.
    }
    // A log that can't be read is left where it is, never written over.
    useLearningStore.setState(saved === "unreadable" ? { log: NO_LEARNING, kept: "visit" } : { log: saved, kept: "browser" });
  };
  load();
  return useTerritoryStore.subscribe((s, prev) => {
    if (s.baseline !== prev.baseline && !s.demo.active) load();
  });
}

export const learnedRules = (): Rules => rulesOf(log());

/** Remember a suggestion and the seller's answer to it. Returns its id, for `forget`. */
export function remember(chore: Chore, yes: boolean, { draft, alone, now = Date.now() }: { draft?: Draft; alone?: boolean; now?: number } = {}): string | undefined {
  if (T().demo.active) return undefined;
  const id = `${chore.id}@${now}`;
  const edit = yes && draft ? readEdit(draft, chore.contact.first, T().viewerName) : undefined;
  update((l) => ({
    ...l,
    suggestions: [
      ...l.suggestions,
      {
        id,
        at: now,
        kind: chore.kind,
        account: chore.accountId,
        person: chore.contact.id,
        days: chore.days,
        answer: yes ? ("yes" as const) : ("no" as const),
        ...(chore.opening !== undefined && { opening: chore.opening }),
        ...(alone && { alone: true as const }),
        ...(edit && { edit }),
      },
    ].slice(-LEARNING_LIMIT),
  }));
  return id;
}

/** A letter that never left teaches nothing. */
export function forget(ids: readonly (string | undefined)[]) {
  if (ids.some(Boolean)) update((l) => ({ ...l, suggestions: l.suggestions.filter((s) => !ids.includes(s.id)) }));
}

export function recordOutcome(ids: readonly string[], outcome: Outcome | undefined) {
  update((l) => ({ ...l, suggestions: l.suggestions.map((s) => (ids.includes(s.id) ? { ...s, outcome } : s)) }));
}

export function answerProposal(p: Proposal, yes: boolean, now = Date.now()) {
  update((l) => (yes ? accept(l, p, now) : decline(l, p, now)));
}

export function takeBack(id: string, now = Date.now()) {
  update((l) => ({ ...l, changes: l.changes.map((c) => (c.id === id && !c.undone ? { ...c, undone: now } : c)) }));
}

export const markReviewed = (now = Date.now()) => update((l) => ({ ...l, reviewed: now }));

export function forgetEverything() {
  update(() => NO_LEARNING);
}

/** The log with what the journal knows filled in. */
export const settledLog = () => settled(log(), T().journal);

/**
 * Whether to offer the weekly review: there is a change to consider, or it is
 * Friday (or a week since the last one) and letters are waiting to be heard
 * about. At most once a day.
 */
export function reviewDue(l: Learning, now = Date.now()): boolean {
  if (l.reviewed && localDate(new Date(l.reviewed)) === localDate(new Date(now))) return false;
  if (propose(l, now)) return true;
  const waiting = unheard(l, now);
  if (!waiting.length) return false;
  const since = l.reviewed ?? l.suggestions[0]?.at ?? now;
  return new Date(now).getDay() === 5 || now - since >= 7 * 86_400_000;
}
