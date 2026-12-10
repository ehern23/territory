import { beforeEach, describe, expect, it } from "vitest";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { buildAccountView, matchesFilter } from "@/store/selectors";
import { presetById } from "@/data/profiles";
import type { Signal } from "@/domain/types";

const S = () => useTerritoryStore.getState();
const today = new Date().toISOString().slice(0, 10);

function live(over: Partial<Signal>): Signal {
  return {
    id: `jpmc.live.${Math.random().toString(36).slice(2)}`,
    accountId: "jpmc",
    type: "hiring-surge",
    strength: "strong",
    title: "9 open roles posted: Lead Software Engineer",
    description: "",
    date: today,
    evidenceType: "live",
    sentiment: "positive",
    lane: "hiring",
    sourceUrl: "https://careers.jpmorgan.com/jobs/1",
    sourceLabel: "careers.jpmorgan.com",
    ...over,
  };
}

beforeEach(() => {
  if (S().profile.id !== "vercel") S().loadProfile(presetById("vercel")!.profile, null, { persist: false, announce: false });
  S().resetDemo();
});

describe("live signals in the account view", () => {
  it("merge with the territory's own signals and raise new growth", () => {
    const base = buildAccountView(S(), "jpmc")!;
    const withLive = buildAccountView({ ...S(), live: { jpmc: [live({}), live({ type: "funding", lane: "buying", title: "JPMorgan commits $10B to AI" })] } }, "jpmc")!;
    expect(withLive.signals.length).toBe(base.signals.length + 2);
    expect(withLive.cues.flush).toBeGreaterThan(base.cues.flush);
    expect(matchesFilter(withLive, "growth")).toBe(true);
  });

  it("turn a fresh trigger into the next best action, with its source", () => {
    S().simulateNeglect("jpmc", 6);
    const v = buildAccountView({ ...S(), live: { jpmc: [live({})] } }, "jpmc")!;
    expect(v.next.trigger?.sourceUrl).toBe("https://careers.jpmorgan.com/jobs/1");
    expect(v.next.reason).toContain("9 open roles posted");
  });

  it("give a neglected account a reason to call", () => {
    S().simulateNeglect("jpmc", 75);
    const v = buildAccountView({ ...S(), live: { jpmc: [live({})] } }, "jpmc")!;
    expect(v.next.title).toMatch(/^Re-engage/);
    expect(v.next.reason).toContain("fresh reason to call");
  });

  it("let a headwind lower health and prompt a check-in", () => {
    const base = buildAccountView(S(), "jpmc")!;
    const v = buildAccountView(
      { ...S(), live: { jpmc: [live({ type: "workforce-reduction", sentiment: "negative", lane: "buying", title: "JPMorgan announces layoffs" })] } },
      "jpmc",
    )!;
    expect(v.health.score).toBeLessThan(base.health.score);
    if (base.health.engagedStakeholders > 0 && v.daysSince <= 30) expect(v.next.title).toBe("Check in on the news");
  });
});

describe("context from the seller's tools", () => {
  it("uses the CRM's real last touch for recency and health", () => {
    S().simulateNeglect("jpmc", 75);
    const cold = buildAccountView(S(), "jpmc")!;
    const touched = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
    const warm = buildAccountView({ ...S(), crm: { jpmc: { lastTouch: touched, contacts: [], opportunities: [], calls: [], sources: ["salesforce"] } } }, "jpmc")!;
    expect(cold.daysSince).toBeGreaterThan(70);
    expect(warm.daysSince).toBe(3);
    expect(warm.health.score).toBeGreaterThan(cold.health.score);
    expect(warm.crm?.sources).toEqual(["salesforce"]);
  });
});
