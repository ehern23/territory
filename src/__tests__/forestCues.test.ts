import { describe, expect, it } from "vitest";
import { forestCues, gladeLife, perchedBirds } from "@/domain/forestCues";
import type { Signal } from "@/domain/types";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const DAY = 86_400_000;
const day = (d: number) => new Date(NOW - d * DAY).toISOString().slice(0, 10);

function sig(over: Partial<Signal>): Signal {
  return {
    id: Math.random().toString(36),
    accountId: "a",
    type: "hiring-surge",
    strength: "strong",
    title: "12 open roles posted",
    description: "",
    date: day(2),
    evidenceType: "live",
    sentiment: "positive",
    ...over,
  };
}

const base = { daysSince: 5, health: 70, now: NOW };

describe("signal → forest mapping", () => {
  it("fresh buying intent and hiring bring new growth and birdsong", () => {
    const quiet = forestCues({ ...base, signals: [] });
    const busy = forestCues({ ...base, signals: [sig({}), sig({ type: "funding", title: "Raises $200M" })] });
    expect(quiet.flush).toBe(0);
    expect(busy.flush).toBeGreaterThan(0.7);
    expect(busy.chorus).toBeGreaterThan(quiet.chorus);
    expect(perchedBirds(busy.chorus)).toBeGreaterThan(perchedBirds(quiet.chorus));
    expect(busy.reasons[0]).toMatch(/^New growth/);
  });

  it("old news does not count as new growth", () => {
    const stale = forestCues({ ...base, signals: [sig({ date: day(80) })] });
    expect(stale.flush).toBe(0);
  });

  it("decays with age: last week's news outweighs last month's", () => {
    const week = forestCues({ ...base, signals: [sig({ type: "funding", date: day(3) }), sig({ type: "ai-initiative", date: day(7) })] });
    const month = forestCues({ ...base, signals: [sig({ type: "funding", date: day(30) }), sig({ type: "ai-initiative", date: day(35) })] });
    expect(week.flush).toBeGreaterThan(month.flush);
  });

  it("routine hiring or good press alone is not new growth (big companies always have both)", () => {
    const hiring = forestCues({ ...base, signals: [sig({ strength: "moderate" })] });
    const press = forestCues({ ...base, signals: [sig({ type: "product-launch" }), sig({ type: "market-expansion" })] });
    expect(hiring.flush).toBe(0);
    expect(press.flush).toBe(0);
    // …but good press still brings a few more birds.
    expect(press.chorus).toBeGreaterThan(forestCues({ ...base, signals: [] }).chorus);
  });

  it("headwinds take the shine off and do not create growth", () => {
    const good = forestCues({ ...base, signals: [sig({})] });
    const mixed = forestCues({ ...base, signals: [sig({}), sig({ sentiment: "negative", type: "workforce-reduction" })] });
    const bad = forestCues({ ...base, signals: [sig({ sentiment: "negative", type: "workforce-reduction" })] });
    expect(mixed.flush).toBeLessThan(good.flush);
    expect(bad.flush).toBe(0);
  });

  it("neutral signals (a leader's post, a departure) are context, not growth", () => {
    expect(forestCues({ ...base, signals: [sig({ sentiment: "neutral", type: "leadership-post" })] }).flush).toBe(0);
  });

  it("an account going cold hushes its glade", () => {
    const warm = forestCues({ ...base, signals: [] });
    const cold = forestCues({ ...base, daysSince: 75, health: 30, signals: [] });
    expect(warm.hush).toBe(0);
    expect(cold.hush).toBeGreaterThan(0.8);
    expect(cold.chorus).toBeLessThan(0.05);
    expect(perchedBirds(cold.chorus)).toBe(0);
    expect(gladeLife(cold.hush)).toBeLessThan(0.4);
    expect(cold.reasons.some((r) => r.startsWith("Quiet glade"))).toBe(true);
  });

  it("fresh intent keeps a neglected account's glade from going silent", () => {
    const cold = forestCues({ ...base, daysSince: 60, signals: [] });
    const coldButHiring = forestCues({ ...base, daysSince: 60, signals: [sig({}), sig({ type: "funding" })] });
    expect(coldButHiring.hush).toBeLessThan(cold.hush);
  });

  it("stays within 0-1", () => {
    const many = forestCues({ ...base, signals: Array.from({ length: 20 }, () => sig({})) });
    for (const v of [many.flush, many.chorus, many.hush]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});
