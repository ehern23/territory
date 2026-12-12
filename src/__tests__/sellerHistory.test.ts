import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRESETS, presetById } from "@/data/profiles";
import { quotaStanding } from "@/domain/quota";
import { JOURNAL_LIMIT, daysElapsed, journalSchema } from "@/domain/history";
import { buildAccountView, summarize } from "@/store/selectors";
import { attachHistory, historyKey } from "@/store/sellerHistory";
import { replayJournal, useTerritoryStore } from "@/store/useTerritoryStore";
import { carryOut, dayInput, waiting } from "@/store/useDayStore";

const S = useTerritoryStore.getState;
const view = (id = "starbucks") => buildAccountView(S(), id)!;
const changeSeller = (id = "vercel") => S().loadProfile(presetById(id)!.profile, null, { persist: false, announce: false });
const storage = new Map<string, string>();
const port = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => { storage.set(k, v); },
  removeItem: (k: string) => { storage.delete(k); },
};
let detach: () => void;
const deal = () => view().opportunities.find((o) => o.maturity)!.opportunity.id;
const standing = (now = new Date()) => quotaStanding({ sellerId: "vercel", potential: 31_000_000, now, bookings: S().bookings })!;

beforeEach(() => {
  changeSeller();
  storage.clear();
  detach = attachHistory(false, () => port);
});
afterEach(() => {
  detach();
  vi.useRealTimers();
});

describe("local seller journal", () => {
  it("restores a meeting with its original date, recency and preparation action, without replaying celebrations", () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 11, 12, 12));
    S().runActivity("starbucks", "exec-meeting");
    const person = view().next.prepareFor!;
    expect(person).toBeTruthy();
    expect(view().next.activity).toBe("review-meeting");
    const meetingDate = S().prospectsById[person].meetingDate;
    const timestamp = view().lastActivity?.timestamp;
    expect(meetingDate).toBe("2026-12-18");
    expect(S().notices.some((n) => n.title.includes("Meeting booked"))).toBe(true);
    vi.advanceTimersByTime(2 * 86400000);
    changeSeller("exa");
    expect(S().journal).toEqual([]);
    changeSeller();
    expect(view().daysSince).toBe(2);
    expect(view().next.prepareFor).toBe(person);
    expect(S().prospectsById[person].meetingDate).toBe(meetingDate);
    expect(view().lastActivity?.timestamp).toBe(timestamp);
    expect(S().notices).toEqual([]);
    expect(S().pulses).toEqual([]);
    vi.advanceTimersByTime(6 * 86400000);
    changeSeller();
    expect(view().next.prepareFor).toBeUndefined();
  });

  it("credits a deal once, removes it from every open total, and reverses on reopen", () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 11, 12, 12));
    const total = () => summarize(S().accounts.map((a) => view(a.id)));
    const before = total();
    const oldQuota = standing();
    const id = deal();
    const amount = view().commercial.dealValues[id];
    S().setWon(id, true);
    S().setWon(id, true);
    expect(S().journal).toHaveLength(1);
    expect(S().latestWin?.amount).toBe(amount);
    expect(view().next.activity).toBe("review-handoff");
    expect(total().pipeline).toBe(before.pipeline - amount);
    expect(total().activeOpportunities).toBe(before.activeOpportunities - 1);
    expect(standing().booked).toBe(oldQuota.booked + amount);
    expect(standing().share).toBeGreaterThan(1);
    expect(dayInput(S(), {}).accounts.some((a) => a.opportunities.some((o) => o.id === id))).toBe(false);
    changeSeller();
    expect(standing().booked).toBe(oldQuota.booked + amount);
    expect(S().latestWin).toBeNull();
    const next = new Date(2027, 0, 1);
    expect(standing(next).booked).toBe(0);
    S().setWon(id, false);
    S().setWon(id, false);
    changeSeller();
    expect(S().journal).toHaveLength(2);
    expect(standing()).toEqual(oldQuota);
    expect(total().pipeline).toBe(before.pipeline);
  });

  it("ignores missing deals and opportunities with no fruit", () => {
    S().setWon("unknown", true);
    const dormant = S().accounts.flatMap((a) => view(a.id).opportunities).find((o) => !o.maturity)!;
    S().setWon(dormant.opportunity.id, true);
    expect(S().journal).toEqual([]);
    expect(storage.size).toEqual(0);
  });

  it("keeps movie actions out of the journal through replay and exit", () => {
    const id = deal();
    S().setWon(id, true);
    const saved = storage.get(historyKey(S()));
    S().startDemo();
    S().runActivity("starbucks", "exec-meeting");
    S().setWon(id, true);
    S().rewindDemo();
    expect(S().bookings).toEqual({});
    S().restoreDemoData();
    S().exitDemo();
    expect(S().bookings[id]).toBeTruthy();
    expect(storage.get(historyKey(S()))).toBe(saved);
    S().resetDemo();
    changeSeller();
    expect(storage.size).toBe(0);
    expect(S().bookings).toEqual({});
  });

  it("preserves undo, simulated time and reactivated branches without persisting free text", () => {
    const person = view().keyPeople[0];
    S().simulateTrigger("jpmc.awm");
    S().simulateNeglect("jpmc", 60);
    S().recordNote(person.id, "Private text");
    S().setProspectStatus(person.id, "disqualified");
    S().undo();
    expect(storage.get(historyKey(S()))).not.toContain("Private text");
    const elapsed = S().daysSince.jpmc;
    changeSeller();
    expect(S().businessUnitsById["jpmc.awm"].status).toBe("reactivating");
    expect(S().prospectsById[person.id].relationshipStatus).toBe(person.relationshipStatus);
    expect(S().daysSince.jpmc).toBe(elapsed);
    expect(view().daysSince).toBe(0);
  });

  it("isolates temporary seller links and protects the saved version", () => {
    S().runActivity("starbucks", "exec-meeting");
    const key = historyKey(S());
    const saved = storage.get(key);
    detach();
    changeSeller();
    detach = attachHistory(true, () => { throw new Error("preview must not read"); });
    expect(S().historyMode).toBe("preview");
    expect(S().journal).toHaveLength(0);
    S().setWon(deal(), true);
    S().resetDemo();
    expect(storage.get(key)).toEqual(saved);
  });

  it("detects stale writes in a second tab and preserves the other copy", () => {
    const key = historyKey(S());
    storage.set(key, "another change");
    S().runActivity("starbucks", "follow-up");
    expect(S().historyMode).toBe("conflict");
    expect(storage.get(key)).toBe("another change");
  });

  it("never overwrites a corrupted copy, even after further activity", () => {
    const key = historyKey(S());
    storage.set(key, "{");
    changeSeller();
    S().runActivity("starbucks", "follow-up");
    expect(S().historyMode).toBe("invalid");
    expect(storage.get(key)).toBe("{");
  });

  it("keeps work usable in memory if storage fails and reports the failure", () => {
    detach();
    detach = attachHistory(false, () => ({ ...port, setItem: () => { throw new Error("quota"); } }));
    S().runActivity("starbucks", "follow-up");
    expect(S().historyMode).toBe("unavailable");
    expect(view().daysSince).toBe(0);
    expect(S().notices.at(-1)?.kind).toBe("warning");
  });

  it("rejects duplicate IDs, mismatched values and unknown events", () => {
    S().setWon(deal(), true);
    const [entry] = S().journal;
    expect(journalSchema.safeParse({ version: 1, entries: [entry, entry] }).success).toBe(false);
    expect(journalSchema.safeParse({ version: 1, entries: [{ ...entry, action: { type: "other" } }] }).success).toBe(false);
    expect(() => replayJournal(S(), [{ ...entry, action: { type: "win", opportunity: "bad", amount: 1 } }])).toThrow();
  });

  it("restores consistent pipeline and health across all preset sellers", () => {
    for (const preset of PRESETS) {
      changeSeller(preset.profile.id);
      const a = S().accounts[0].id;
      S().runActivity(a, "discovery-call");
      S().runActivity(a, "follow-up");
      const before = view(a);
      changeSeller(preset.profile.id);
      expect(S().historyMode).toBe("local");
      expect(view(a).health).toEqual(before.health);
      expect(view(a).pipeline).toEqual(before.pipeline);
      expect(view(a).daysSince).toBe(0);
    }
  });

  it("treats an outbound meeting request as a touch, never a confirmed booking", () => {
    const chore = waiting()[0];
    const before = S().activities.filter((a) => a.kind === "meeting").length;
    carryOut({ ...chore, kind: "meeting" });
    expect(S().activities.filter((a) => a.kind === "meeting")).toHaveLength(before);
    expect(S().activities.at(-1)?.kind).toBe("contacted");
  });

  it("ages a won account during a simulated absence without changing its booked quarter", () => {
    S().setWon(deal(), true);
    const asOf = new Date();
    const quota = standing(asOf);
    S().simulateNeglect("starbucks", 60);
    changeSeller();
    expect(view().daysSince).toBe(60);
    expect(standing(asOf)).toEqual(quota);
  });

  it("books six local calendar days ahead even just before midnight", () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 11, 28, 23, 58));
    S().runActivity("starbucks", "exec-meeting");
    const person = view().next.prepareFor!;
    expect(S().prospectsById[person].meetingDate).toBe("2027-01-03");
  });

  it("keeps a full journal readable and refuses to truncate earlier entries", () => {
    const key = historyKey(S());
    const at = Date.now();
    const entries = Array.from({ length: JOURNAL_LIMIT }, (_, i) => ({
      id: String(i), at, action: { type: "follow-up", account: "starbucks" },
    }));
    const saved = JSON.stringify({ version: 1, entries });
    storage.set(key, saved);
    changeSeller();
    expect(S().historyMode).toBe("local");
    expect(S().journal).toHaveLength(JOURNAL_LIMIT);
    S().runActivity("starbucks", "follow-up");
    expect(S().historyMode).toBe("unavailable");
    expect(storage.get(key)).toBe(saved);
  });

  it("ages touches at calendar boundaries", () => {
    expect(daysElapsed(+new Date(2026, 11, 31, 23, 59), +new Date(2027, 0, 1, 0, 1))).toBe(1);
  });
});
