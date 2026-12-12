import { describe, expect, it } from "vitest";
import { buildAccountView, overviewCompanies, type AccountView } from "@/store/selectors";
import { useTerritoryStore } from "@/store/useTerritoryStore";

describe("territory overview", () => {
  it("keeps company marks in dock order and counts multiple deals only in active opps", () => {
    const state = useTerritoryStore.getState();
    const base = buildAccountView(state, state.accounts[0].id)!;
    function view(name: string, band: AccountView["health"]["band"], tier: 1 | 2, count: number, open: number): AccountView {
      return {
        ...base,
        account: { ...base.account, name },
        health: { ...base.health, band },
        commercial: { ...base.commercial, tier },
        pipeline: { ...base.pipeline, count, open },
      };
    }
    expect(overviewCompanies([
      view("Zinc", "cooling", 2, 2, 1_000_000),
      view("Ash", "healthy", 1, 1, 999_999),
      view("Elm", "at-risk", 1, 0, 0),
    ])).toEqual({
      attention: ["Zinc", "Elm"],
      pipeline: ["Zinc"],
      tier1: ["Ash", "Elm"],
      opportunities: ["Zinc", "Zinc", "Ash"],
    });
  });

  it("switches logo filters and clears the highlight on a second tap", () => {
    const { setFilter } = useTerritoryStore.getState();
    setFilter("pipeline");
    expect(useTerritoryStore.getState().filter).toBe("pipeline");
    setFilter("tier1");
    expect(useTerritoryStore.getState().filter).toBe("tier1");
    setFilter("tier1");
    expect(useTerritoryStore.getState().filter).toBe("all");
  });
});
