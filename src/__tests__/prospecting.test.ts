import { describe, expect, it } from "vitest";
import { employerKeys, influenceOf, leadToProspect, leadsFromHits, parseProfile, peopleQueries, personaOf, rankLeads, worksAt } from "@/domain/prospecting";

const jpmc = { id: "jpmc", name: "JPMorgan Chase", units: [{ id: "jpmc.ai", name: "Firmwide AI/ML Platform" }, { id: "jpmc.cib", name: "Corporate & Investment Bank" }] };

// Shapes recorded from Exa people search on 2026-12-10 (FIXTURE).
const hits = [
  { url: "https://linkedin.com/in/neelamuhilvannan", title: "Neela Muhil Vannan (Muhil)", text: "# Neela Muhil Vannan (Muhil)\n\nHead of AI Platform Services for Firmwide AI/ML Platform at JPMorgan Chase & Co. | AI Systems builder | Public Speaker\n\nEdinburgh, Scotland, United Kingdom\n\n500 connections" },
  { url: "https://linkedin.com/in/anandraj72", title: "Anand Rajagopalan", text: "# Anand Rajagopalan\n\nChief Technology & AI Infrastructure Executive | Enterprise AI Platforms | Managing Director @ JPMorgan | Former CTO\n\nNew York, New York, United States (US)" },
  { url: "https://linkedin.com/in/someone-else", title: "Sam Example", text: "# Sam Example\n\nVP Engineering at Globex | ex-JPMorgan Chase\n\nAustin, Texas, United States" },
  { url: "https://linkedin.com/company/jpmorgan", title: "JPMorgan Chase", text: "# JPMorgan Chase\n\nBanking" },
];

describe("prospecting", () => {
  it("asks one people search per buyer persona, at most five", () => {
    const q = peopleQueries(jpmc, ["CTO", "VP Engineering", "cto", "Head of Platform", "CISO", "Procurement", "CFO"]);
    expect(q.map((x) => x.persona)).toEqual(["CTO", "VP Engineering", "Head of Platform", "CISO", "Procurement"]);
    expect(q[0].query).toBe("CTO at JPMorgan Chase");
  });

  it("recognises the employer in a headline, and not a former one", () => {
    expect(employerKeys("JPMorgan Chase")).toEqual(["jpmorganchase", "jpmorgan"]);
    expect(employerKeys("American Express")).toEqual(["americanexpress"]);
    expect(worksAt("Managing Director @ JPMorgan | Former CTO", "JPMorgan Chase")).toBe(true);
    expect(worksAt("VP Engineering at Globex | ex-JPMorgan Chase", "JPMorgan Chase")).toBe(false);
    expect(worksAt("Former CTO, JPMorgan Chase", "JPMorgan Chase")).toBe(false);
    expect(worksAt("Director, American Airlines", "American Express")).toBe(false);
  });

  it("reads name, headline and location from a profile", () => {
    const p = parseProfile(hits[0])!;
    expect(p.name).toBe("Neela Muhil Vannan (Muhil)");
    expect(p.headline).toMatch(/^Head of AI Platform Services/);
    expect(p.location).toBe("Edinburgh, Scotland, United Kingdom");
  });

  it("grades seniority and buying role from the title", () => {
    expect(influenceOf("Chief Technology Officer")).toBe(5);
    expect(influenceOf("Managing Director")).toBe(4);
    expect(influenceOf("VP Engineering")).toBe(3);
    expect(influenceOf("Vice President, Engineering - Walmart | Ex-Google")).toBe(3);
    expect(personaOf("CISO")).toBe("Security");
    expect(personaOf("VP, Platform Engineering")).toBe("Technical Buyer");
    expect(personaOf("Chief Technology Officer")).toBe("Executive Sponsor");
  });

  it("keeps current employees only, on the right limb, most senior first", () => {
    const leads = rankLeads(leadsFromHits(jpmc, "Head of AI Platform", hits));
    expect(leads.map((l) => l.name)).toEqual(["Anand Rajagopalan", "Neela Muhil Vannan (Muhil)"]);
    expect(leads[1].businessUnitId).toBe("jpmc.ai");
    expect(leads[0].influence).toBe(5);
  });

  it("turns a lead into a sourced, researched prospect", () => {
    const [lead] = leadsFromHits(jpmc, "Head of AI Platform", [hits[0]]);
    const units = [
      { id: "jpmc.cib", status: "dormant", teams: [{ id: "jpmc.cib.t" }] },
      { id: "jpmc.ai", status: "active", teams: [{ id: "jpmc.ai.t" }] },
    ];
    const p = leadToProspect(lead, "jpmc", units)!;
    expect(p.businessUnitId).toBe("jpmc.ai");
    expect(p.relationshipStatus).toBe("researched");
    expect(p.evidenceType).toBe("live");
    expect(p.sourceUrl).toBe("https://linkedin.com/in/neelamuhilvannan");
    expect(p.title).toBe("Head of AI Platform Services for Firmwide AI/ML Platform at JPMorgan Chase & Co.");
  });
});
