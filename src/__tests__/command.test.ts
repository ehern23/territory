import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { buildAccountView, summarize, type AccountView } from "@/store/selectors";
import { needsAttention } from "@/domain/health";
import { DEFAULT_PROFILE, PRESETS, presetById } from "@/data/profiles";
import { useGuideStore } from "@/store/useGuideStore";
import { useSkyStore } from "@/store/useSkyStore";
import { useUiStore } from "@/store/useUiStore";
import { nearly, queryTokens, rank, tokens } from "@/components/command/match";
import { QUESTIONS, alsoCalled, respond, territoryEntries, type Entry } from "@/components/command/entries";
import { actionEntries, suggestedActions } from "@/components/command/actions";
import { choose, closeCommandBar, openCommandBar } from "@/components/command/CommandBar";

const S = () => useTerritoryStore.getState();
const load = (id: string) => S().loadProfile(presetById(id)!.profile, null, { persist: false, announce: false });
const views = () => S().accounts.map((a) => buildAccountView(S(), a.id)).filter((v): v is AccountView => Boolean(v));
const ask = (q: string) => {
  const v = views();
  const actions = actionEntries();
  return respond(q, v, territoryEntries(v), actions, suggestedActions(actions));
};
const first = (q: string): Entry | undefined => ask(q).groups[0]?.entries[0];

beforeEach(() => {
  load("anthropic");
  S().setIntroDone();
  useGuideStore.setState({ stage: null, shot: null });
  useUiStore.setState({ command: false, lit: null });
});
afterAll(() => S().loadProfile(DEFAULT_PROFILE, null, { persist: false, announce: false }));

describe("matching words", () => {
  it("reads names the way people type them", () => {
    expect(tokens("Procter & Gamble")).toEqual(["procter", "gamble"]);
    expect(tokens("AT&T’s")).toEqual(["atts"]);
    expect(queryTokens("who are the people at Intuit?")).toEqual(["people", "intuit"]);
    // All filler: it is all there is to go on.
    expect(queryTokens("who")).toEqual(["who"]);
  });

  it("forgives one slip, and only when nothing matches as typed", () => {
    expect(nearly("pfzier", "pfizer")).toBe(true);
    expect(nearly("pfizr", "pfizer")).toBe(true);
    expect(nearly("intel", "intuit")).toBe(false);
    const both = [{ title: "Stripe" }, { title: "Strips" }];
    expect(rank("stripe", both).map((r) => r.entry.title)).toEqual(["Stripe"]);
    expect(rank("strixe", both).length).toBeGreaterThan(0);
    expect(rank("strixe", both, true)).toEqual([]);
  });

  it("knows what a job is also called", () => {
    expect(alsoCalled("Chief Technology Officer, Digital Industries").split(" ")).toContain("cto");
    expect(alsoCalled("Chief Digital & Technology Officer").split(" ")).toContain("cto");
    expect(alsoCalled("Chief Information Security Officer").split(" ")).toContain("ciso");
    expect(alsoCalled("Staff Engineer")).toBe("");
  });
});

describe("finding", () => {
  it.each(PRESETS.map((p) => p.profile.id))("%s: every account comes first when its own name is typed", (id) => {
    load(id);
    for (const a of S().accounts) expect(first(a.name)?.id).toBe(`account:${a.id}`);
  });

  it.each([
    ["pfi", "account:pfizer"],
    ["pfzier", "account:pfizer"],
    ["sunset", "do:time:17.4"],
    ["fog", "do:weather:mist"],
    ["reset", "do:reset"],
    ["sell for stripe", "do:sell:stripe"],
  ])("%s → %s", (q, id) => expect(first(q)?.id).toBe(id));

  it("finds Procter & Gamble by its initials", () => {
    for (const q of ["pg", "p&g", "P&G"]) expect(first(q)?.title).toBe("Procter & Gamble");
  });

  it("narrows by kind and company together", () => {
    const deals = ask("pfizer deals").groups.flatMap((g) => g.entries);
    expect(deals.length).toBeGreaterThan(0);
    expect(deals.every((e) => e.kind === "deal" && e.accountId === "pfizer")).toBe(true);
    const people = ask("people at intuit").groups.flatMap((g) => g.entries);
    expect(people.every((e) => e.kind === "person" && e.accountId === "intuit")).toBe(true);
  });

  it("says so when there is nothing", () => {
    expect(ask("xqzzy")).toEqual({ groups: [], lit: null });
  });

  it("never lists the same thing twice", () => {
    for (const q of ["", "who needs me today", "deals", "a", "biggest", "pfizer", "quiet"]) {
      const ids = ask(q).groups.flatMap((g) => g.entries.map((e) => e.id));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe("asking", () => {
  it.each(PRESETS.map((p) => p.profile.id))("%s: who needs me today agrees with the territory panel", (id) => {
    load(id);
    const v = views();
    const need = v.filter((x) => needsAttention(x.health)).map((x) => x.account.id);
    const { groups, lit } = ask("who needs me today?");
    expect(groups[0].label).toBe("Who needs me today?");
    if (!need.length) return expect(groups[0].entries).toEqual([]);
    expect(need).toEqual(expect.arrayContaining(lit!));
    // The same order as "Where to focus next".
    const panel = summarize(v).priorities.map((p) => p.accountId).filter((x) => need.includes(x));
    expect(lit!.slice(0, panel.length)).toEqual(panel);
    expect(groups[0].line).toContain(String(need.length));
  });

  it("understands a question before it is finished, and each one typed out in full", () => {
    for (const q of ["who nee", "who needs", "today"]) expect(ask(q).groups[0].label).toBe("Who needs me today?");
    for (const q of QUESTIONS) if (q.answer(views())) expect(ask(q.title).groups[0].label).toBe(q.title);
  });

  it("puts the longest silence first", () => {
    const { groups } = ask("who has gone quiet");
    const quiet = groups[0].entries.map((e) => S().daysSince[e.accountId!]);
    expect(quiet).toEqual([...quiet].sort((a, b) => b - a));
    expect(quiet.every((d) => d >= 14)).toBe(true);
  });

  it("lights trees only for a question", () => {
    expect(ask("").lit).toBeNull();
    expect(ask("pfizer").lit).toBeNull();
    expect(ask("biggest deals").lit!.length).toBeGreaterThan(0);
  });

  it("doesn't offer what it can't answer", () => {
    // No live research in a test, so there is no new growth to point to.
    expect(ask("").groups.flatMap((g) => g.entries).some((e) => e.id === "question:growth")).toBe(false);
  });
});

describe("going there", () => {
  const entry = (kind: Entry["kind"]) => territoryEntries(views()).find((e) => e.kind === kind && e.accountId === "pfizer")!;

  it("opens the account, the person or the deal", () => {
    choose(entry("account"));
    expect(S()).toMatchObject({ mode: "account", activeAccountId: "pfizer", selectedProspectId: null });
    choose(entry("person"));
    expect(S()).toMatchObject({ activeAccountId: "pfizer", selectedProspectId: entry("person").targetId, panelTab: "organization" });
    choose(entry("deal"));
    expect(S()).toMatchObject({ selectedOpportunityId: entry("deal").targetId, selectedProspectId: null, panelTab: "overview" });
  });

  it("does what the button does", () => {
    choose(first("sunrise")!);
    expect(useSkyStore.getState()).toMatchObject({ timeMode: "manual", manualHours: 6.6 });
    useSkyStore.getState().setTimeMode("live");
    choose(entry("account"));
    choose(first("back to the forest")!);
    expect(S().mode).toBe("forest");
  });

  it("offers the opening again, by any of its names", () => {
    for (const q of ["replay intro", "watch the opening", "genesis", "cinematic"]) expect(first(q)?.id).toBe("do:opening");
  });

  it("waits while the falcon is leading", () => {
    useGuideStore.setState({ stage: "day" });
    openCommandBar();
    expect(useUiStore.getState().command).toBe(false);
    useGuideStore.setState({ stage: null });
    S().startDemo();
    openCommandBar();
    expect(useUiStore.getState().command).toBe(false);
    S().exitDemo();
  });

  it("leaves no tree lit behind it", () => {
    useUiStore.setState({ command: true, lit: ["pfizer"] });
    closeCommandBar();
    expect(useUiStore.getState()).toMatchObject({ command: false, lit: null });
  });
});
