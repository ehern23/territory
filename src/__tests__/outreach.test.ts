import { beforeEach, describe, expect, it } from "vitest";
import { presetById } from "@/data/profiles";
import { outreachCounts } from "@/store/selectors";
import { useTerritoryStore } from "@/store/useTerritoryStore";

const state = useTerritoryStore.getState;
const counts = (id: string) => outreachCounts(state().accountsById[id], state().activities);

describe("individual outreach tallies", () => {
  beforeEach(() => {
    state().loadProfile(presetById("anthropic")!.profile, null, { persist: false, announce: false });
    state().resetDemo();
  });

  it("includes the starting contact once, follows notes and rolls back with undo", () => {
    const p = Object.values(state().prospectsById).find((v) => v.relationshipStatus === "contacted")!;
    expect(counts(p.accountId).get(p.id)).toBe(1);
    state().recordNote(p.id);
    state().recordNote(p.id);
    expect(counts(p.accountId).get(p.id)).toBe(3);
    state().undo();
    expect(counts(p.accountId).get(p.id)).toBe(2);
  });

  it("counts a first send once and ignores account history and research", () => {
    const p = Object.values(state().prospectsById).find((v) => v.relationshipStatus === "unworked")!;
    state().setProspectStatus(p.id, "researched");
    expect(counts(p.accountId).has(p.id)).toBe(false);
    state().setProspectStatus(p.id, "contacted");
    expect(counts(p.accountId).get(p.id)).toBe(1);
    state().undo();
    expect(counts(p.accountId).has(p.id)).toBe(false);
  });

  it("attributes a follow-up to the selected recipient alone", () => {
    const id = state().accounts[0].id;
    const before = counts(id);
    state().runActivity(id, "follow-up");
    const recipient = state().activities.at(-1)!.prospectId!;
    expect(recipient).toBeTruthy();
    before.set(recipient, (before.get(recipient) ?? 0) + 1);
    expect(counts(id)).toEqual(before);
  });
});
