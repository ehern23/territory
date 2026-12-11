import { describe, expect, it } from "vitest";
import { daysSinceDate, fromSalesforce, importCsv, matchAccount, mergeContext, parseAmount, parseCsv, parseDate, salesforceQueries, type ImportResult } from "@/domain/revenueContext";

const territory = [
  { id: "jpmc", name: "JPMorganChase" },
  { id: "walmart", name: "Walmart" },
  { id: "amex", name: "American Express" },
];

const ok = (r: ReturnType<typeof importCsv>) => {
  if ("error" in r) throw new Error(r.error);
  return r as ImportResult;
};

describe("revenue context", () => {
  it("parses CSV with quotes, commas and newlines inside fields", () => {
    expect(parseCsv('a,b\n"x, y","say ""hi""\nthere"\r\n')).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"\nthere'],
    ]);
  });

  it("matches CRM account names to territory accounts", () => {
    expect(matchAccount("JPMorgan Chase & Co.", territory)).toBe("jpmc");
    expect(matchAccount("Walmart Inc.", territory)).toBe("walmart");
    expect(matchAccount("American Express Company", territory)).toBe("amex");
    expect(matchAccount("Target Corporation", territory)).toBeUndefined();
  });

  it("reads amounts and dates as exports write them", () => {
    expect(parseAmount("$1,250,000")).toBe(1_250_000);
    expect(parseAmount("1.2M")).toBe(1_200_000);
    expect(parseDate("12/3/2026")).toBe("2026-12-03");
    expect(parseDate("2026-11-20T14:00:00Z")).toBe("2026-11-20");
  });

  it("imports a Salesforce contacts report", () => {
    const r = ok(
      importCsv(
        "Account Name,First Name,Last Name,Title,Email,Last Activity\nJPMorgan Chase & Co.,Thea,Halloran,VP Platform,thea@example.com,11/28/2026\nTarget,Joe,Bloggs,CTO,,\n",
        territory,
      ),
    );
    expect(r.kind).toBe("contacts");
    expect(r.matched.jpmc.contacts[0]).toMatchObject({ name: "Thea Halloran", title: "VP Platform" });
    expect(r.matched.jpmc.lastTouch).toBe("2026-11-28");
    expect(r.unmatched).toEqual(["Target"]);
  });

  it("imports a HubSpot deals report and a Gong calls export", () => {
    const deals = ok(importCsv("Deal Name,Associated Company,Amount,Deal Stage,Close Date\nAgent platform pilot,Walmart,450000,Contract sent,2027-01-31\n", territory, "hubspot"));
    expect(deals.kind).toBe("opportunities");
    expect(deals.matched.walmart.opportunities[0]).toEqual({ name: "Agent platform pilot", amount: 450000, stage: "Contract sent", closeDate: "2027-01-31" });
    const calls = ok(importCsv("Call Title,Started,Company,Participants,Call URL\nDiscovery: platform team,2026-12-08 15:00,American Express,Jane Doe; Sam Lee,https://app.gong.io/call?id=1\n", territory, "gong"));
    expect(calls.kind).toBe("calls");
    expect(calls.matched.amex.calls[0].date).toBe("2026-12-08");
    expect(calls.matched.amex.lastTouch).toBe("2026-12-08");
  });

  it("refuses a file without an account column", () => {
    expect(importCsv("Name,Title\nA,B\n", territory)).toHaveProperty("error");
  });

  it("merges tools: latest touch wins, contacts and calls de-duplicated", () => {
    const a = { lastTouch: "2026-11-01", contacts: [{ name: "Thea" }], opportunities: [], calls: [], sources: ["salesforce" as const] };
    const b = { lastTouch: "2026-12-01", contacts: [{ name: "thea" }, { name: "Raj" }], opportunities: [], calls: [{ title: "x", date: "2026-12-01" }], sources: ["gong" as const] };
    const m = mergeContext(a, b);
    expect(m.lastTouch).toBe("2026-12-01");
    expect(m.contacts).toHaveLength(2);
    expect(m.sources).toEqual(["salesforce", "gong"]);
    expect(daysSinceDate("2026-12-01", Date.parse("2026-12-10T12:00:00Z"))).toBe(9);
    // Calendar days, whatever the hour: just after and just before midnight UTC.
    expect(daysSinceDate("2026-12-08", Date.parse("2026-12-11T00:52:00Z"))).toBe(3);
    expect(daysSinceDate("2026-12-08", Date.parse("2026-12-11T23:59:00Z"))).toBe(3);
    expect(daysSinceDate("2026-12-11", Date.parse("2026-12-11T00:01:00Z"))).toBe(0);
    expect(daysSinceDate("2026-12-12", Date.parse("2026-12-11T10:00:00Z"))).toBe(0);
  });

  it("maps a direct Salesforce sync (query results) into the same context", () => {
    const q = salesforceQueries(["JPMorganChase", "O'Reilly Media"]);
    expect(q.accounts).toContain("Name LIKE 'JPMorgan%'");
    expect(q.accounts).toContain("Name LIKE 'O\\'Reilly%'");
    const ctx = fromSalesforce(
      {
        accounts: [{ Name: "JPMorgan Chase & Co.", LastActivityDate: "2026-12-02", Owner: { Name: "Erik H" } }],
        contacts: [{ Name: "Thea Halloran", Title: "VP Platform", Account: { Name: "JPMorgan Chase & Co." }, LastActivityDate: "2026-12-05" }],
        opportunities: [{ Name: "AI delivery platform", Amount: 1800000, StageName: "Technical validation", CloseDate: "2027-03-31", Account: { Name: "JPMorgan Chase & Co." } }],
      },
      territory,
    );
    expect(ctx.jpmc.owner).toBe("Erik H");
    expect(ctx.jpmc.lastTouch).toBe("2026-12-05");
    expect(ctx.jpmc.contacts).toHaveLength(1);
    expect(ctx.jpmc.opportunities[0].amount).toBe(1_800_000);
  });
});
