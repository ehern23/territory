import { localDate, sinceWin } from "@/domain/history";
import { create } from "zustand";
import { planDay, type Chore, type ChoreKind, type DayInput } from "@/domain/day";
import type { Draft } from "@/domain/letter";
import { realAddress, sendApproved } from "@/intel/mail";
import { liveSignalsByAccount, useIntelStore } from "./useIntelStore";
import { useGuideStore } from "./useGuideStore";
import { useTerritoryStore } from "./useTerritoryStore";
import { readyToOffer, useTrustStore } from "./useTrustStore";
import { forget, learnedRules, remember } from "./useLearningStore";

/**
 * Start my day: the decisions waiting, one at a time, then one flight that
 * delivers every letter that got a yes, tree to tree. Each delivery changes
 * the seller's own territory through the store's ordinary actions, so the
 * tree answers for real (and Undo still works); "not today" only moves on.
 */

export type DayPhase =
  /** What was done without asking, since it has been trusted. */
  | "receipts"
  /** A letter to approve. */
  | "letter"
  /** Everything is answered, and the approved letters are on their round. */
  | "sent"
  /** "Want me to handle these?" */
  | "trust";

interface DayStore {
  phase: DayPhase | null;
  chore: Chore | null;
  queue: Chore[];
  /** Said yes to, with the seller's own changes, in the order they were answered. */
  approved: Chore[];
  /** How many of those have arrived. */
  delivered: number;
  /** Done without asking in this step. */
  alone: Chore[];
  offer: ChoreKind | null;
  /** Answered since the territory was loaded, so nothing is asked twice. */
  answered: ReadonlySet<string>;
  set: (patch: Partial<Omit<DayStore, "set">>) => void;
}

export const useDayStore = create<DayStore>((set) => ({
  phase: null,
  chore: null,
  queue: [],
  approved: [],
  delivered: 0,
  alone: [],
  offer: null,
  answered: new Set<string>(),
  set: (patch) => set(patch),
}));

const T = () => useTerritoryStore.getState();
const D = () => useDayStore.getState();

export { localDate };

type Source = Pick<
  ReturnType<typeof T>,
  "profile" | "accounts" | "commercial" | "prospectsById" | "businessUnitsById" | "daysSince" | "signals" | "bookings"
>;

export function dayInput(t: Source, live: DayInput["live"], date = localDate()): DayInput {
  return {
    sellerId: t.profile.id,
    date,
    accounts: t.accounts.map((a) => ({ ...a, opportunities: a.opportunities.filter((o) => !t.bookings[o.id]) })),
    commercial: t.commercial,
    prospectsById: t.prospectsById,
    businessUnitsById: t.businessUnitsById,
    daysSince: Object.fromEntries(t.accounts.map((a) => [a.id, Math.min(t.daysSince[a.id] ?? 14, sinceWin(t.bookings, a.id, Date.now()))])),
    signals: t.signals,
    live,
  };
}

/** Everything waiting for the seller right now. */
export function waiting(): Chore[] {
  return planDay({ ...dayInput(T(), liveSignalsByAccount(useIntelStore.getState().byAccount)), rules: learnedRules() }, D().answered);
}

/** Make it so in the territory. */
export function carryOut(chore: Chore) {
  const id = chore.contact.id;
  if (chore.wakes) T().simulateTrigger(chore.wakes);
  const status = T().prospectsById[id]?.relationshipStatus;
  if (status === "unworked" || status === "researched") T().setProspectStatus(id, "contacted", { silent: true });
  else T().recordNote(id);
}

const answer = (ids: string[]) => useDayStore.setState((s) => ({ answered: new Set([...s.answered, ...ids]) }));

/**
 * Do everything in the queue that has been trusted; what is left needs the
 * seller. A letter that would really leave by email always does.
 */
function handleTrusted(queue: Chore[]): { alone: Chore[]; rest: Chore[] } {
  const trusted = new Set(useTrustStore.getState().handles);
  const mine = (c: Chore) => trusted.has(c.kind) && !realAddress(c);
  const alone = queue.filter(mine);
  for (const c of alone) {
    remember(c, true, { alone: true });
    carryOut(c);
  }
  answer(alone.map((c) => c.id));
  return { alone, rest: queue.filter((c) => !mine(c)) };
}

export function startDay() {
  const queue = waiting();
  if (!queue.length || T().demo.active) return;
  useGuideStore.getState().set({ stage: "day" });
  T().setOnboardingOpen(false);
  const { alone, rest } = handleTrusted(queue);
  D().set({ queue: rest, approved: [], delivered: 0, alone, chore: null, offer: null, phase: alone.length ? "receipts" : null });
  if (!alone.length) nextChore();
}

// Animation is sufficient for sample actions. A real touch requires a receipt
// from the provider, and must never cross a reset, profile change or guided film.
async function sendLetters(approved: Chore[]) {
  const before = T();
  const sent = await sendApproved(approved);
  if (T().baseline !== before.baseline || T().demo.active || before.resetEpoch !== T().resetEpoch) return;
  for (const c of approved) {
    if (c.approvedAddress && sent.includes(c.id)) carryOut(c);
  }
  forget(approved.filter((c) => c.approvedAddress && !sent.includes(c.id)).map((c) => c.logged));
}

/** On to the next decision; after the last, the round; and back to the forest when there is nothing to carry. */
export function nextChore() {
  const { queue: waiting, approved } = D();
  const [chore, ...queue] = waiting;
  if (chore) return D().set({ phase: "letter", chore, queue, alone: [], offer: null });
  if (!approved.length) return endDay();
  // The emails go now, together; the flight is how they are seen to arrive.
  void sendLetters(approved);
  D().set({ phase: "sent", chore: approved[0], alone: [], offer: null, delivered: 0 });
}

/** The seller's answer. `draft` is the letter as they left it, when they changed it. */
export function answerChore(yes: boolean, draft?: Draft, shownAddress?: string | null) {
  const { chore, phase } = D();
  if (!chore || phase !== "letter") return;
  answer([chore.id]);
  const logged = remember(chore, yes, { draft });
  if (yes) {
    useTrustStore.getState().approve(chore.kind);
    const approvedAddress = shownAddress === undefined ? realAddress(chore) : shownAddress;
    D().set({ approved: [...D().approved, { ...chore, draft: draft ?? chore.draft, approvedAddress, logged }] });
  }
  nextChore();
}

/** The letter on this stop has arrived: its account knows. Safe to call twice. */
export function deliver() {
  const { chore, phase, approved, delivered } = D();
  if (phase !== "sent" || !chore || approved[delivered]?.id !== chore.id) return;
  if (!chore.approvedAddress) carryOut(chore);
  D().set({ delivered: delivered + 1 });
}

/** It has been seen to arrive: on to the next tree, and after the last, perhaps an offer. */
export function afterDelivery() {
  if (D().phase !== "sent") return;
  deliver();
  const { approved, delivered } = D();
  if (approved[delivered]) return D().set({ chore: approved[delivered] });
  nextOffer();
}

/** One kind at a time, for what has been approved often enough. */
function nextOffer() {
  const trust = useTrustStore.getState();
  const kind = [...new Set(D().approved.map((c) => c.kind))].find((k) => readyToOffer(trust, k));
  if (kind) D().set({ phase: "trust", offer: kind });
  else endDay();
}

export function answerOffer(yes: boolean) {
  const { offer } = D();
  if (!offer) return;
  useTrustStore.getState().handle(offer, yes);
  nextOffer();
}

/** Hand a kind of task back: it asks again from now on. What was already sent stays sent. */
export function askAgain() {
  for (const kind of new Set(D().alone.map((c) => c.kind))) useTrustStore.getState().handle(kind, false);
  nextChore();
}

/** Back to the forest. Leaving early takes back no yes: what was approved is still delivered. */
export function endDay() {
  const { phase, approved, delivered } = D();
  if (phase === "letter" && approved.length) void sendLetters(approved);
  for (const c of approved.slice(delivered)) if (!c.approvedAddress) carryOut(c);
  D().set({ phase: null, chore: null, queue: [], approved: [], delivered: 0, alone: [], offer: null });
  useGuideStore.getState().set({ stage: null, shot: null });
  if (T().mode === "account") T().returnToForest();
  else T().resetCamera();
}

// A new seller, a reset or the tour starts the day afresh.
useTerritoryStore.subscribe((s, prev) => {
  if (s.baseline !== prev.baseline || s.resetEpoch !== prev.resetEpoch) {
    useDayStore.setState({ answered: new Set(), phase: null, queue: [], approved: [], delivered: 0, alone: [], chore: null, offer: null });
  }
});
