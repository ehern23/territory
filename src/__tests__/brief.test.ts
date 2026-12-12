import { describe, it, expect } from "vitest";
import { examples, packet, planBrief, type Fact } from "@/domain/brief";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useRevenueStore } from "@/store/useRevenueStore";
import { buildAccountView } from "@/store/selectors";
import { presetById } from "@/data/profiles";

describe.each(["starbucks", "ford", "nike"])("Source review · %s", (id) => {
  useTerritoryStore.getState().loadProfile(presetById("vercel")!.profile, null, { persist: false, announce: false });
  const view = buildAccountView(useTerritoryStore.getState(), id)!;
  const now = Date.now();
  const rows = examples(view.account);
  const [call, promise, meeting] = rows;
  const plan = (r: Fact[], ignore: string[] = []) => planBrief(view, r, ignore, now);
  it("accepts a dated, matched report but keeps a similar name out", () => {
    expect(packet.parse(rows)).toHaveLength(4);
    expect(plan([{ ...call, company: call.company + " Holdings" }]).call).toBeUndefined();
    expect(plan([{ ...call, accountId: id + "2" }]).rejected).toBe(1);
    expect(plan([call, call]).valid).toHaveLength(1);
    expect(plan(rows).action).toContain(promise.owner);
    expect(plan(rows, ["Slack|02"]).action).toContain(meeting.title);
    expect(plan([{ ...promise, owner: undefined }]).action).toContain("Assign");
  });
  it("keeps cancelled and disputed meetings out even after a delayed delivery", () => {
    const cancelled = { ...meeting, updated: new Date(now).toISOString(), status: "cancelled" as const };
    expect(plan([cancelled, meeting]).meeting).toBeUndefined();
    expect(plan([{ ...meeting, when: "2020-01-01" }, meeting]).conflicts).toBe(1);
    expect(plan([{ ...meeting, when: "2020-01-01" }, meeting]).meeting).toBeUndefined();
    expect(plan([{ ...meeting, status: "tentative" }]).meeting).toBeUndefined();
    expect(plan([{ ...promise, status: "done" }]).promise).toBeUndefined();
    expect(plan([]).action).toBeTruthy();
  });
  it("bounds Exa triggers by account, freshness, evidence and feedback", () => {
    const fresh = {
      ...view.signals[0],
      accountId: id,
      id: "news",
      title: "Launch",
      date: new Date(now - 3000).toISOString(),
      strength: "strong" as const,
      evidenceType: "live" as const,
      sourceUrl: "https://example.org/news",
    };
    const v = {
      ...view,
      signals: [fresh, { ...fresh, date: "2020-01-01", id: "old" }, { ...fresh, id: "other", accountId: "other" }],
    };
    expect(planBrief(v, [], [], now).signal?.id).toBe("news");
    expect(planBrief(v, [], ["Exa|news"], now).signal).toBeUndefined();
  });
});
it("removing Gong also removes derived context but keeps Salesforce", () => {
  const s = useRevenueStore.getState();
  for (const source of ["salesforce", "gong"] as const)
    s.apply("test", source, {
      kind: "calls",
      matched: {
        a: { contacts: [], calls: [{ title: source, date: "2026-06-01" }], opportunities: [], sources: [source] },
      },
      rows: 1,
      unmatched: [],
    });
  s.clear("test", "gong");
  expect(useRevenueStore.getState().byProfile.test.accounts.a.calls.map((c) => c.title)).toEqual(["salesforce"]);
  s.clear("test");
});

import { subsequentOutcome, type Verdict } from "@/domain/brief";
it("shows both disputed versions, ignores other companies and flags old commitments", () => {
  const v = buildAccountView(useTerritoryStore.getState(), "starbucks")!;
  const [, p] = examples(v.account);
  const plan = planBrief(v, [p, { ...p, owner: "Other" }, { ...p, company: "Wrong" }], [], Date.now());
  expect(plan.disputed.map((r) => r.owner)).toEqual(["Alex Chen", "Other"]);
  expect(planBrief(v, [{ ...p, updated: "2020-01-01T00:00:00Z" }], [], Date.now()).stale).toBe(true);
});
it("counts later activity only for this account and reverses reopened wins", () => {
  const v = buildAccountView(useTerritoryStore.getState(), "starbucks")!;
  const rating: Verdict = { decision: "useful", kind: "meeting", at: 100 };
  const opportunity = v.account.opportunities[0].id;
  const entry = { id: "w", at: 150, action: { type: "win" as const, opportunity, amount: 7 } };
  const result = (rows: import("@/domain/history").JournalEntry[]) => subsequentOutcome(rating, v.account, rows, 200);
  expect(result([entry])).toBe("Deal won");
  expect(
    result([
      { ...entry, at: 99 },
      { ...entry, action: { ...entry.action, opportunity: "wrong" } },
    ]),
  ).toBe("Awaiting activity");
  expect(result([entry, { id: "r", at: 151, action: { type: "reopen", opportunity } }])).toBe("Awaiting activity");
  expect(subsequentOutcome(rating, v.account, [{ ...entry, at: 800000000 }], 900000000)).toContain("No activity");
});
