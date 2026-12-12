import { describe, expect, it } from "vitest";
import { PACE_RANGE, quarterOf, quotaStanding, roundMoney } from "@/domain/quota";
import { PRESETS } from "@/data/profiles";

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);

describe("quota: the quarter", () => {
  it("knows which quarter it is and how much of it has gone", () => {
    const q = quarterOf(at(2026, 12, 11));
    expect(q.label).toBe("Q4");
    expect(q.elapsed).toBeGreaterThan(0.75);
    expect(q.elapsed).toBeLessThan(0.8);
    expect(q.daysLeft).toBe(21);
    expect(quarterOf(at(2026, 1, 1, 0)).label).toBe("Q1");
    expect(quarterOf(at(2026, 1, 1, 0)).elapsed).toBe(0);
    expect(quarterOf(at(2026, 6, 30, 23)).label).toBe("Q2");
    expect(quarterOf(at(2026, 7, 1)).label).toBe("Q3");
  });
});

describe("quota: the seller's number", () => {
  const potential = 34_000_000;
  it("is a round tenth of the book's potential", () => {
    expect(quotaStanding({ sellerId: "anthropic", potential, now: at(2026, 12, 11) })?.target).toBe(3_400_000);
    expect(roundMoney(2_437_000)).toBe(2_400_000);
    expect(quotaStanding({ sellerId: "x", potential: 0, now: at(2026, 12, 11) })).toBeNull();
  });

  it("stays the same on every visit, and differs from seller to seller", () => {
    const a = quotaStanding({ sellerId: "anthropic", potential, now: at(2026, 12, 11) });
    expect(quotaStanding({ sellerId: "anthropic", potential, now: at(2026, 12, 11) })).toEqual(a);
    const shares = new Set(PRESETS.map((p) => quotaStanding({ sellerId: p.profile.id, potential, now: at(2026, 12, 11) })!.booked));
    expect(shares.size).toBeGreaterThan(PRESETS.length / 2);
  });

  it("only grows through the quarter, staying near an even pace", () => {
    for (const { profile } of PRESETS) {
      let last = -1;
      for (let day = 1; day <= 92; day += 7) {
        const s = quotaStanding({ sellerId: profile.id, potential, now: new Date(2026, 9, day, 12) })!;
        expect(s.booked).toBeGreaterThanOrEqual(last);
        last = s.booked;
        expect(s.share).toBeGreaterThanOrEqual(s.pace * PACE_RANGE[0] - 1e-6);
        expect(s.share).toBeLessThanOrEqual(s.pace * PACE_RANGE[1] + 1e-6);
        expect(s.vsPace).toBeCloseTo(s.booked - s.target * s.pace, 3);
      }
    }
  });
});
