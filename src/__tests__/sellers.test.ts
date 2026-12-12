import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { buildAccountView, summarize } from "@/store/selectors";
import { MOVIE_SCENES, answerTour, applyDemoStep, demoPlan, movieContext, tourDraft } from "@/components/demo/script";
import { DEFAULT_PROFILE, STARTER_PROFILE, archetypeProfile, archetypeSeeds, presetById, resolveTerritory } from "@/data/profiles";
import { useTourStore } from "@/store/useTourStore";
import { accountIds, accountPosition, accountSlotIndex } from "@/three/layout";
import { researchToTerritory, type ResearchOutput } from "@/data/profiles/research";
import { POST } from "@/app/api/territory/route";

const S = () => useTerritoryStore.getState();
const view = (id: string) => buildAccountView(S(), id)!;
const total = () => summarize(S().accounts.map((a) => view(a.id)));
const stripe = presetById("stripe")!;
const VERCEL = presetById("vercel")!.profile;

beforeEach(() => {
  S().loadProfile(VERCEL, null, { persist: false, announce: false });
});
afterAll(() => {
  S().loadProfile(DEFAULT_PROFILE, null, { persist: false, announce: false });
});

describe("starter territory", () => {
  it("is the neutral default: no seller, household-name targets", () => {
    expect(DEFAULT_PROFILE).toBe(STARTER_PROFILE);
    const t = resolveTerritory(STARTER_PROFILE);
    expect(t.territory.accounts.map((a) => a.name)).toEqual(["Nike", "Delta Air Lines", "Disney", "Marriott", "Target", "Spotify", "FedEx", "Starbucks"]);
    expect(JSON.stringify(t.territory).toLowerCase()).not.toContain("vercel");
  });

  it("restores from a saved profile without seeds", () => {
    S().loadProfile({ ...STARTER_PROFILE, role: "SDR" }, null, { persist: false });
    expect(S().accounts[0].name).toBe("Nike");
    expect(S().profile.role).toBe("SDR");
  });
});

describe("loadProfile", () => {
  it("rebuilds every derived slice for the new seller", () => {
    S().enterAccount("jpmc");
    S().setFilter("attention");
    S().loadProfile(stripe.profile, null, { persist: false });
    const s = S();
    expect(s.profile.id).toBe("stripe");
    expect(s.accounts.map((a) => a.id)).toEqual(stripe.seeds.map((seed) => seed.id));
    expect(Object.keys(s.accountsById)).toHaveLength(8);
    expect(Object.keys(s.commercial).sort()).toEqual(stripe.seeds.map((seed) => seed.id).sort());
    expect(s.daysSince.doordash).toBe(2);
    expect(s.daysSince.wayfair).toBe(83);
    expect(Object.values(s.prospectsById).every((p) => s.accountsById[p.accountId])).toBe(true);
    expect(Object.values(s.opportunitiesById).every((o) => s.accountsById[o.accountId])).toBe(true);
    expect(s.signals.every((x) => s.accountsById[x.accountId])).toBe(true);
    expect(s.mode).toBe("forest");
    expect(s.activeAccountId).toBeNull();
    expect(s.filter).toBe("all");
    expect(s.notices.at(-1)?.title).toBe("Selling for Stripe");
  });

  it("derives the starting activity history from the data", () => {
    const vercel = S().activities;
    expect(vercel.some((a) => a.accountId === "jpmc" && a.message === "Meeting booked with Director, Internal Developer Platform")).toBe(true);
    expect(vercel.some((a) => a.accountId === "jpmc" && a.message === "Engineer's Platform AI-Assisted Delivery qualified")).toBe(true);
    S().loadProfile(stripe.profile, null, { persist: false });
    const acts = S().activities;
    expect(acts.every((a) => S().accountsById[a.accountId])).toBe(true);
    expect(acts.some((a) => a.accountId === "doordash" && a.kind === "meeting")).toBe(true);
    // The most recent touch per account is the recorded last activity.
    const latest = acts.filter((a) => a.accountId === "doordash").sort((x, y) => y.timestamp - x.timestamp)[0];
    expect(latest.message).toBe(S().commercial.doordash.lastActivity);
  });

  it("resets to the active seller's starting territory", () => {
    S().loadProfile(stripe.profile, null, { persist: false });
    const initial = total();
    S().simulateNeglect("doordash", 40);
    S().runActivity("atlassian", "multithread");
    expect(total().health).not.toBe(initial.health);
    S().resetDemo();
    expect(S().profile.id).toBe("stripe");
    expect(total()).toEqual(initial);
  });

  it("returns to the untouched Vercel territory", () => {
    const before = JSON.stringify(total());
    S().loadProfile(stripe.profile, null, { persist: false });
    S().loadProfile(VERCEL, null, { persist: false });
    expect(S().accounts.map((a) => a.id)).toEqual(["jpmc", "walmart", "disney", "amex", "nike", "starbucks", "marriott", "ford"]);
    expect(JSON.stringify(total())).toBe(before);
  });

  it("slots any territory into the same eight glades", () => {
    const vercelJpmc = accountPosition("jpmc");
    S().loadProfile(stripe.profile, null, { persist: false });
    expect(accountIds()).toEqual(S().accounts.map((a) => a.id));
    expect(accountSlotIndex("doordash")).toBe(0);
    expect(accountSlotIndex("wayfair")).toBe(7);
    expect(accountSlotIndex("jpmc")).toBe(-1);
    const flagship = accountPosition("doordash");
    expect(Math.abs(flagship.x - vercelJpmc.x)).toBeLessThan(6);
    expect(Math.abs(flagship.z - vercelJpmc.z)).toBeLessThan(6);
  });
});

describe("demo film for any seller", () => {
  const sellers = [
    ["starter", () => S().loadProfile(STARTER_PROFILE, null, { persist: false })],
    ["stripe", () => S().loadProfile(stripe.profile, null, { persist: false })],
    ["ramp", () => S().loadProfile(presetById("ramp")!.profile, null, { persist: false })],
    ["archetype", () => S().loadProfile(archetypeProfile("Northwind Security", "AE"), archetypeSeeds("security"), { persist: false })],
  ] as const;
  const at = (id: string) => MOVIE_SCENES.findIndex((sc) => sc.id === id);
  /** Jump to a scene and let its cue play. */
  const play = (id: string) => {
    applyDemoStep(at(id));
    MOVIE_SCENES[at(id)].cue?.run(demoPlan());
  };
  const context = () => {
    const s = S();
    const views = s.accounts.map((a) => buildAccountView(s, a.id)!);
    return movieContext(s, views, summarize(views), useTourStore.getState());
  };

  it.each(sellers)("%s: the story plays on its flagship and every caption reads", (_, load) => {
    load();
    const plan = demoPlan();
    expect(plan.focusId).toBe(S().accounts[0].id);
    expect(plan.expansionOppId).toBeTruthy();
    expect(plan.dormantUnitId).toBeTruthy();

    const tour = plan.tour!;
    expect(tour).toBeTruthy();

    applyDemoStep(at("height"));
    expect(S().activeAccountId).toBe(plan.focusId);
    expect(MOVIE_SCENES[at("height")].caption(context()).sub).toContain(S().accounts[0].name);

    // Someone real to write to, at an account that has cooled, and a different one to celebrate.
    expect(tour.deal.accountId).not.toBe(tour.rescue.accountId);
    expect(S().prospectsById[tour.rescue.contact.id].accountId).toBe(tour.rescue.accountId);
    const draft = tourDraft(tour);
    // Every underlined fact has to be in the letter, or it can't be underlined.
    for (const fact of draft.facts) expect(draft.paragraphs.join(" ")).toContain(fact.phrase);

    applyDemoStep(at("letter"));
    const cold = view(tour.rescue.accountId).health;
    expect(cold.band).not.toBe("thriving");
    answerTour(true);
    play("sent");
    expect(view(tour.rescue.accountId).health.score).toBeGreaterThan(cold.score);
    // The caption says "healthy again", so it has to be.
    expect(["healthy", "thriving"]).toContain(view(tour.rescue.accountId).health.band);

    for (const yes of [true, false]) {
      useTourStore.setState({ approved: yes, trusted: yes });
      for (let i = 0; i < MOVIE_SCENES.length; i++) {
        const scene = MOVIE_SCENES[i];
        applyDemoStep(i);
        const captions = [scene.caption(context())];
        scene.cue?.run(demoPlan());
        if (scene.after) captions.push(scene.after(context()));
        for (const c of captions) {
          expect(c.line.length).toBeGreaterThan(10);
          // Only a letter speaks for itself.
          if (scene.asks !== "letter") expect(c.sub?.length).toBeGreaterThan(10);
          expect(`${c.line} ${c.sub ?? ""}`).not.toMatch(/JPMorgan|Engineer's Platform|Thea Halloran|undefined|NaN|null|\$0\b/);
        }
        for (const st of scene.stats?.(context()) ?? []) expect(Number.isFinite(st.value)).toBe(true);
      }
    }
    S().exitDemo();
  });
});

describe("ICP research", () => {
  const account = (name: string, extra: Partial<ResearchOutput["accounts"][number]> = {}): ResearchOutput["accounts"][number] => ({
    name,
    sector: "Logistics",
    thesis: `${name} moves a lot of money.`,
    tier: 1.4,
    potentialArr: 90_000_000,
    motion: "payments modernization",
    lastActivity: "Discovery call",
    units: [
      { key: "Pay Ops", name: "Payments Operations", shortName: null, status: "active", thesis: "Owns payments.", fn: "payments" },
      { key: "fin", name: "Finance", shortName: "Fin", status: "dormant", thesis: "Finance.", fn: "Finance" },
      { key: "eng", name: "Engineering", shortName: null, status: "dormant", thesis: "Engineering.", fn: "not-a-function" },
    ],
    stakeholders: [
      { key: "cfo", title: "Chief Financial Officer", persona: "Economic Buyer", influence: 9, unit: "fin", status: "unworked", hypothesis: "Budget." },
      { key: "dir", title: "Director, Payments", persona: "technical buyer", influence: 4, unit: "Pay Ops", status: "meeting", hypothesis: "Owner." },
      { key: "pm", title: "Product Manager, Checkout", persona: "Champion", influence: 3, unit: "missing", status: "engaged", hypothesis: "Champion." },
    ],
    opportunities: [
      { key: "x", name: "Checkout modernization", unit: "fin", value: 1_000, stage: "Forming", stakeholders: ["dir", "pm", "ghost"], nextStep: "Scope it." },
      { key: "y", name: "Global expansion", unit: "Pay Ops", value: 2_000_000, stage: "Forming", stakeholders: ["cfo", "dir"], nextStep: "Exec session." },
    ],
    signals: [{ title: "Hiring", description: "Payments roles.", type: "hiring-surge", strength: "loud", unit: null }],
    intelligence: [{ category: "Business Model", title: "Marketplace", summary: "Moves money." }],
    ...extra,
  });

  const output: ResearchOutput = {
    seller: {
      productName: "Northwind Pay",
      product: "Payments for marketplaces",
      category: "Payments Infrastructure",
      icp: "Marketplaces.",
      valueProps: ["Faster payouts"],
      personas: ["Head of Payments"],
      motion: "Payments Modernization",
    },
    accounts: [account("Northwind Pay"), account("Globex"), account("Initech"), account("Umbrella"), account("Hooli"), account("Broken", { units: [] })],
  };

  it("validates, clamps and pads a research answer into eight seeds", () => {
    const result = researchToTerritory("Northwind Pay", "AE", "payments", output)!;
    expect(result.profile.source).toBe("researched");
    expect(result.profile.id).toBe("custom:northwind-pay");
    expect(result.profile.category).toBe("payments infrastructure");
    expect(result.seeds).toHaveLength(8);
    expect(result.seeds.map((s) => s.name)).not.toContain("Northwind Pay");
    expect(result.seeds.map((s) => s.name)).not.toContain("Broken");
    const globex = result.seeds.find((s) => s.name === "Globex")!;
    expect(globex.tier).toBe(1);
    expect(globex.potentialArr).toBe(50_000_000);
    expect(globex.units.map((u) => u.status)).toEqual(["active", "dormant", "active"]);
    expect(globex.units[2].fn).toBe("business");
    expect(globex.stakeholders[0].influence).toBe(5);
    expect(globex.stakeholders[1].persona).toBe("Technical Buyer");
    expect(globex.stakeholders[2].unit).toBe(globex.units[0].key);
    // First opportunity is never latent and never hangs on a dormant limb.
    expect(globex.opportunities[0].stage).toBe("Discovery");
    expect(globex.opportunities[0].unit).toBe(globex.units[0].key);
    expect(globex.opportunities[0].value).toBe(50_000);
    expect(globex.opportunities[0].stakeholders).toEqual(["dir", "pm"]);
    expect(globex.opportunities[1].stage).toBe("Forming");
    expect(globex.signals[0].strength).toBe("moderate");

    S().loadProfile(result.profile, result.seeds, { persist: false });
    expect(S().accounts).toHaveLength(8);
    expect(S().profile.source).toBe("researched");
  });

  it("rejects answers with too little to use", () => {
    expect(researchToTerritory("Northwind Pay", "AE", "payments", { ...output, accounts: output.accounts.slice(0, 2) })).toBeNull();
  });

  it("route answers 501 when no API key is configured", async () => {
    const key = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      const res = await POST(new Request("http://localhost/api/territory", { method: "POST", body: JSON.stringify({ company: "Northwind Pay", role: "AE" }) }));
      expect(res.status).toBe(501);
    } finally {
      if (key !== undefined) process.env.ANTHROPIC_API_KEY = key;
    }
  });
});
