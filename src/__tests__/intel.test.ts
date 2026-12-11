import { describe, expect, it } from "vitest";
import {
  classify,
  intelQueries,
  linkedinAuthor,
  matchUnit,
  mentionsCompany,
  normalizeHits,
  rankSignals,
  roleTitle,
  strengthOf,
  type WebHit,
} from "@/domain/intel";
import { computeHealth } from "@/domain/health";
import type { Signal, SignalLane } from "@/domain/types";
// FIXTURE: raw Exa results recorded on 2026-12-10, used only by tests.
import fixture from "./fixtures/exa-intel.fixture.json";

const NOW = Date.parse("2026-12-10T21:00:00Z");
const DAY = 86_400_000;
const daysAgo = (d: number) => new Date(NOW - d * DAY).toISOString();

const walmart = {
  id: "walmart",
  name: "Walmart",
  ticker: "WMT",
  units: [
    { id: "walmart.tech", name: "Walmart Global Tech" },
    { id: "walmart.connect", name: "Walmart Connect", shortName: "Advertising" },
  ],
};

function hit(over: Partial<WebHit>): WebHit {
  return { url: "https://news.example.com/a", title: "Walmart news", publishedDate: daysAgo(2), text: "", ...over };
}

describe("intel queries", () => {
  it("asks three lanes per account, each with a freshness floor", () => {
    const q = intelQueries(walmart, NOW, "AI platform");
    expect(q.map((x) => x.lane)).toEqual(["buying", "hiring", "leaders"]);
    expect(q[1].query).toContain("AI platform");
    expect(q[2].includeDomains).toEqual(["linkedin.com"]);
    for (const x of q) expect(Date.parse(x.startPublishedDate)).toBeLessThan(NOW);
  });
});

describe("relevance", () => {
  it("keeps hits that name the company, its site or its ticker", () => {
    expect(mentionsCompany(hit({ title: "Walmart opens a new hub" }), walmart)).toBe(true);
    expect(mentionsCompany(hit({ url: "https://careers.walmart.com/jobs/1", title: "Staff Engineer" }), walmart)).toBe(true);
    expect(mentionsCompany(hit({ title: "WMT rises on earnings" }), walmart)).toBe(true);
    expect(mentionsCompany(hit({ title: "Target expands same-day delivery" }), walmart)).toBe(false);
  });

  it("matches multi-word names without matching on a common word alone", () => {
    const amex = { name: "American Express" };
    expect(mentionsCompany(hit({ title: "American Express expands travel" }), amex)).toBe(true);
    expect(mentionsCompany(hit({ title: "American Airlines adds routes" }), amex)).toBe(false);
  });
});

describe("classification", () => {
  it.each<[string, SignalLane, string, string]>([
    ["Nike announces layoffs as part of restructuring", "buying", "workforce-reduction", "negative"],
    ["Walmart names former BlackRock exec as new CEO of Flipkart", "buying", "executive-change", "positive"],
    ["CFO steps down after 12 years", "buying", "executive-change", "neutral"],
    ["Walmart backs $500 million energy deal", "buying", "funding", "positive"],
    ["Bank issues RFP for a new payments platform", "buying", "vendor-evaluation", "positive"],
    ["Amex rolls out agentic AI to card members", "buying", "ai-initiative", "positive"],
    ["Retailer's quarterly revenue falls short and guidance cut", "buying", "earnings-priority", "negative"],
    ["Nike and SMU extend partnership", "buying", "market-expansion", "positive"],
  ])("%s", (text, lane, type, sentiment) => {
    const c = classify(text, lane)!;
    expect(c.type).toBe(type);
    expect(c.sentiment).toBe(sentiment);
  });

  it("drops news that describes nothing a seller can act on", () => {
    expect(classify("A look at holiday store hours", "buying")).toBeNull();
  });

  it("treats every leader post as a leadership signal and job pages as hiring", () => {
    expect(classify("What a week it was", "leaders")!.type).toBe("leadership-post");
    expect(classify("Staff Machine Learning Engineer", "hiring")!.type).toBe("hiring-surge");
  });

  it("weighs fresh news above old news", () => {
    expect(strengthOf(0.85, 1)).toBe("strong");
    expect(strengthOf(0.85, 90)).not.toBe("strong");
    expect(strengthOf(0.4, 60)).toBe("weak");
  });
});

describe("normalisation", () => {
  it("turns a news hit into a live, sourced signal on the right limb", () => {
    const [s] = normalizeHits({
      account: walmart,
      lane: "buying",
      now: NOW,
      hits: [hit({ url: "https://corporate.walmart.com/news/tech", title: "Walmart Global Tech launches an AI agent platform for engineers", publishedDate: daysAgo(3) })],
    });
    expect(s.evidenceType).toBe("live");
    expect(s.lane).toBe("buying");
    expect(s.type).toBe("ai-initiative");
    expect(s.sourceUrl).toBe("https://corporate.walmart.com/news/tech");
    expect(s.sourceLabel).toBe("corporate.walmart.com");
    expect(s.businessUnitId).toBe("walmart.tech");
    expect(s.date).toBe(daysAgo(3).slice(0, 10));
  });

  it("drops stale, undated, off-topic and duplicate hits", () => {
    const out = normalizeHits({
      account: walmart,
      lane: "buying",
      now: NOW,
      hits: [
        hit({ url: "https://a.com/1", title: "Walmart launches drone delivery", publishedDate: daysAgo(400) }),
        hit({ url: "https://a.com/2", title: "Walmart launches drone delivery", publishedDate: null }),
        hit({ url: "https://a.com/3", title: "Target launches drone delivery" }),
        hit({ url: "https://a.com/4", title: "Walmart launches drone delivery" }),
        hit({ url: "https://a.com/4", title: "Walmart launches drone delivery" }),
      ],
    });
    expect(out.map((s) => s.sourceUrl)).toEqual(["https://a.com/4"]);
  });

  it("collapses job postings into one hiring signal with every posting as a source", () => {
    const out = normalizeHits({
      account: walmart,
      lane: "hiring",
      now: NOW,
      hits: [1, 2, 3, 4].map((i) =>
        hit({ url: `https://careers.walmart.com/us/en/jobs/R-${i}`, title: `(USA) Staff, Machine Learning Engineer ${i} at Walmart`, publishedDate: i === 4 ? null : daysAgo(i * 5) }),
      ),
    });
    expect(out).toHaveLength(1);
    expect(out[0].type).toBe("hiring-surge");
    expect(out[0].title).toMatch(/^4 open roles posted/);
    expect(out[0].sources).toHaveLength(4);
    expect(out[0].title).not.toMatch(/at Walmart/);
  });

  it("keeps LinkedIn posts, not profiles, and names the author", () => {
    const out = normalizeHits({
      account: walmart,
      lane: "leaders",
      now: NOW,
      hits: [
        hit({ url: "https://www.linkedin.com/posts/suresh-kumar-cto_ai-agents-activity-75187", title: "AI agents are moving from answering questions to taking action at Walmart | LinkedIn" }),
        hit({ url: "https://www.linkedin.com/in/someone-at-walmart", title: "Someone | Walmart | LinkedIn" }),
      ],
    });
    expect(out).toHaveLength(1);
    expect(out[0].title).toMatch(/^Suresh Kumar on LinkedIn: AI agents/);
    expect(out[0].sourceLabel).toBe("LinkedIn");
  });

  it("merges the same story from several outlets and keeps the strongest first", () => {
    const base = { accountId: "walmart", evidenceType: "live" as const, description: "", sentiment: "positive" as const, lane: "buying" as const, type: "funding" as const };
    const ranked = rankSignals([
      { ...base, id: "1", strength: "moderate", title: "Walmart backs $500 million energy deal", date: "2026-12-09", sources: [{ url: "a", label: "a" }] },
      { ...base, id: "2", strength: "strong", title: "Walmart backs $500 million energy deal", date: "2026-12-10", sources: [{ url: "b", label: "b" }] },
      { ...base, id: "3", strength: "weak", title: "Walmart opens stores in Mexico", date: "2026-12-01" },
    ]);
    expect(ranked.map((s) => s.id)).toEqual(["2", "3"]);
    expect(ranked[0].sources?.map((x) => x.url)).toEqual(["b", "a"]);
  });

  it("reads author names and role titles cleanly", () => {
    expect(linkedinAuthor("https://www.linkedin.com/posts/albert-greenberg-376a39_what-a-week-activity-1")).toBe("Albert Greenberg");
    expect(roleTitle("(USA) Senior, Machine Learning Engineer at Walmart", "Walmart")).toBe("Senior Machine Learning Engineer");
    expect(matchUnit("Walmart news about stores", walmart.units, "Walmart")).toBeUndefined();
  });

  it("normalises recorded Exa results (fixture) into a small, sourced, on-topic set", () => {
    const accounts = { walmart, jpmc: { id: "jpmc", name: "JPMorgan Chase", ticker: "JPM" } };
    const now = Date.parse(fixture.recordedAt);
    for (const [id, lanes] of Object.entries(fixture.accounts)) {
      const account = accounts[id as keyof typeof accounts];
      const all = (Object.entries(lanes) as [SignalLane, WebHit[]][]).flatMap(([lane, hits]) => normalizeHits({ account, lane, hits, now }));
      const ranked = rankSignals(all, 6);
      expect(ranked.length).toBeGreaterThanOrEqual(3);
      expect(ranked.length).toBeLessThanOrEqual(6);
      expect(ranked.filter((s) => s.lane === "hiring")).toHaveLength(1);
      for (const s of ranked) {
        expect(s.evidenceType).toBe("live");
        expect(s.sourceUrl).toMatch(/^https?:\/\//);
        expect(s.accountId).toBe(id);
        expect(now - Date.parse(s.date)).toBeLessThanOrEqual(120 * DAY);
      }
    }
  });
});

describe("headwinds and health", () => {
  const sig = (over: Partial<Signal>): Signal => ({
    id: "x",
    accountId: "a",
    type: "workforce-reduction",
    strength: "strong",
    title: "Layoffs announced",
    description: "",
    date: "2026-12-01",
    evidenceType: "live",
    ...over,
  });

  it("counts layoffs against health and names them as a driver", () => {
    const calm = computeHealth({ prospects: [], opportunities: [], daysSinceActivity: 5, signals: [] });
    const hit = computeHealth({ prospects: [], opportunities: [], daysSinceActivity: 5, signals: [sig({ sentiment: "negative" })] });
    expect(hit.score).toBeLessThan(calm.score);
    expect(hit.drivers.some((d) => d.tone === "negative" && d.label.startsWith("Headwind"))).toBe(true);
  });

  it("leaves demo signals (no sentiment) counting for health as before", () => {
    const none = computeHealth({ prospects: [], opportunities: [], daysSinceActivity: 5, signals: [] });
    const demo = computeHealth({ prospects: [], opportunities: [], daysSinceActivity: 5, signals: [sig({ type: "ai-initiative", evidenceType: "demo" })] });
    expect(demo.score).toBeGreaterThan(none.score);
  });
});
