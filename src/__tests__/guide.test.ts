import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { buildAccountView } from "@/store/selectors";
import { afterDelivery, answerChore, answerOffer, askAgain, dayInput, deliver, endDay, localDate, startDay, useDayStore, waiting } from "@/store/useDayStore";
import { guided, useGuideStore } from "@/store/useGuideStore";
import { readyToOffer, useTrustStore } from "@/store/useTrustStore";
import { TRUST_AFTER, planDay, teaser, type Chore } from "@/domain/day";
import { MOVIE_SCENES, answerTour, applyDemoStep, demoPlan } from "@/components/demo/script";
import { editDraft, letterText } from "@/domain/letter";
import { DEFAULT_PROFILE, PRESETS, presetById } from "@/data/profiles";
import { GUIDE_HOURS, guideOffsetHours } from "@/three/genesis/timeline";
import { SEASON_DAY, celestial } from "@/three/sky/celestial";
import { composeSky, sky } from "@/three/sky/skyState";
import { WEATHER } from "@/three/sky/weather";
import { updateSunlitLeaf } from "@/three/flora/floraMaterials";
import { createRng } from "@/lib/random";

const S = () => useTerritoryStore.getState();
const D = () => useDayStore.getState();
const view = (id: string) => buildAccountView(S(), id)!;
const load = (id: string) => S().loadProfile(presetById(id)!.profile, null, { persist: false, announce: false });
const nothing = { yes: {}, declinedAt: {}, handles: [] };
const dates = Array.from({ length: 30 }, (_, i) => localDate(new Date(2026, 0, 5 + i)));

beforeEach(() => {
  load("stripe");
  useTrustStore.setState(nothing);
  useDayStore.setState({ phase: null, chore: null, queue: [], approved: [], delivered: 0, alone: [], offer: null, answered: new Set() });
  useGuideStore.setState({ stage: null, shot: null });
});
afterAll(() => S().loadProfile(DEFAULT_PROFILE, null, { persist: false, announce: false }));

describe("the day's decisions", () => {
  it.each(PRESETS.map((p) => p.profile.id))("%s: a short list of real people, each with a finished letter", (id) => {
    load(id);
    for (const date of dates.slice(0, 10)) {
      const chores = planDay(dayInput(S(), {}, date));
      expect(chores.length).toBeGreaterThan(0);
      expect(chores.length).toBeLessThanOrEqual(6);
      // One decision per account: the same company never comes up twice in a morning.
      expect(new Set(chores.map((c) => c.accountId)).size).toBe(chores.length);
      for (const c of chores) {
        expect(S().prospectsById[c.contact.id]?.accountId).toBe(c.accountId);
        expect(c.reasons.length).toBeGreaterThan(0);
        for (const fact of c.draft.facts) expect(c.draft.paragraphs.join(" ")).toContain(fact.phrase);
        expect([c.line, c.sub, c.done.line, c.done.sub, c.draft.subject, ...c.draft.paragraphs, ...c.reasons].join(" ")).not.toMatch(/undefined|NaN|null|\$0\b/);
      }
      // No two follow-ups in one morning are worded the same.
      const bodies = chores.filter((c) => c.kind === "follow-up").map((c) => c.draft.paragraphs[1]);
      expect(new Set(bodies).size).toBe(bodies.length);
    }
  });

  it("is the same all day, and different most mornings", () => {
    const news = dates.map((date) => {
      const a = planDay(dayInput(S(), {}, date));
      expect(planDay(dayInput(S(), {}, date))).toEqual(a);
      return a.find((c) => c.kind === "news")?.id ?? "none";
    });
    // Not every morning has news, and it isn't always the same news.
    expect(news).toContain("none");
    expect(new Set(news).size).toBeGreaterThan(2);
  });

  it("puts today's real news ahead of the built-in kind", () => {
    const account = S().accounts[3];
    const signal = { id: "live-1", accountId: account.id, type: "news", title: "Opens a second data centre", description: "Announced this week.", date: dates[0], strength: 0.8, sentiment: "positive", sources: [{ url: "https://example.com/a", label: "example.com" }] };
    const live = { [account.id]: [signal] } as unknown as Parameters<typeof dayInput>[1];
    const first = planDay(dayInput(S(), live, dates[0]))[0];
    expect(first).toMatchObject({ kind: "news", accountId: account.id, source: { url: "https://example.com/a" } });
    expect(first.wakes).toBeUndefined();
    // Last month's news is not news.
    const old = { [account.id]: [{ ...signal, date: "2025-10-01" }] } as unknown as Parameters<typeof dayInput>[1];
    expect(planDay(dayInput(S(), old, dates[0])).some((c) => c.id === "news:live-1")).toBe(false);
  });

  it("only hints at what is waiting", () => {
    expect(teaser([])).toBeNull();
    const chores = planDay(dayInput(S(), {}, dates[0]));
    expect(teaser(chores)).toBeTruthy();
  });
});

describe("start my day", () => {
  it("changes the territory on a yes, and leaves it alone on a no", () => {
    startDay();
    expect(guided()).toBe(true);
    expect(D().phase).toBe("letter");
    const declined = D().chore!;
    const before = S().prospectsById;
    answerChore(false);
    expect(S().prospectsById).toBe(before);
    expect(D().chore?.id).not.toBe(declined.id);

    // Every letter is answered first; nothing is sent, and no tree moves, until the last.
    const yes: Chore[] = [];
    const days = new Map(S().accounts.map((a) => [a.id, view(a.id).daysSince]));
    while (D().phase === "letter" && yes.length < 8) {
      yes.push(D().chore!);
      answerChore(true);
      for (const c of yes) expect(view(c.accountId).daysSince).toBe(days.get(c.accountId));
    }
    expect(yes.length).toBeGreaterThan(1);
    // Then one round, in the order they were answered, and each account answers as its letter lands.
    const round: string[] = [];
    while (D().phase === "sent" && round.length < 8) {
      const c = D().chore!;
      round.push(c.id);
      const health = view(c.accountId).health.score;
      deliver();
      deliver();
      expect(D().delivered).toBe(round.length);
      expect(view(c.accountId).health.score).toBeGreaterThanOrEqual(health);
      expect(view(c.accountId).daysSince).toBe(0);
      afterDelivery();
    }
    expect(round).toEqual(yes.map((c) => c.id));
    while (D().phase === "trust") answerOffer(false);
    expect(guided()).toBe(false);
    // Nothing is asked twice, the one turned down included.
    expect(waiting().some((c) => c.id === declined.id)).toBe(false);
  });

  it("goes straight back to the forest when nothing was approved", () => {
    startDay();
    while (D().phase === "letter") answerChore(false);
    expect([guided(), D().phase]).toEqual([false, null]);
  });

  it("still delivers what was approved when the seller leaves early", () => {
    startDay();
    const a = D().chore!;
    answerChore(true);
    endDay();
    expect(view(a.accountId).daysSince).toBe(0);
    expect(D().approved).toEqual([]);
  });

  it("sends the seller's own words when they changed the letter", () => {
    startDay();
    const { draft, contact } = D().chore!;
    const changed = editDraft(draft, contact.first, "Ana", { subject: "  Hello\n again ", text: "Hi,\n\nCoffee?  \n\n" });
    expect(changed).toMatchObject({ subject: "Hello again", edited: "Hi,\n\nCoffee?" });
    expect(letterText(changed, contact.first, "Ana")).toBe("Hi,\n\nCoffee?");
    answerChore(true, changed);
    expect(D().approved[0].draft).toEqual(changed);
    // Opened and closed again, or emptied, it is still the letter that was written.
    const same = { subject: draft.subject, text: letterText(draft, contact.first, "Ana") };
    expect(editDraft(changed, contact.first, "Ana", same)).toEqual(draft);
    expect(editDraft(draft, contact.first, "Ana", { subject: " ", text: "  \n " })).toEqual(draft);
    endDay();
  });

  it("stands aside for the tour", () => {
    S().startDemo();
    startDay();
    expect(D().phase).toBeNull();
    S().exitDemo();
  });

  it("gives the controls back however it ends", () => {
    startDay();
    endDay();
    expect([guided(), D().phase, D().chore]).toEqual([false, null, null]);
    expect(S().mode).toBe("forest");
  });
});

describe("trust", () => {
  it("is offered one kind at a time, after enough yeses, and not again straight after a no", () => {
    const t = () => useTrustStore.getState();
    for (let i = 0; i < TRUST_AFTER - 1; i++) t().approve("follow-up");
    expect(readyToOffer(t(), "follow-up")).toBe(false);
    t().approve("follow-up");
    expect(readyToOffer(t(), "follow-up")).toBe(true);
    expect(readyToOffer(t(), "meeting")).toBe(false);
    t().handle("follow-up", false);
    expect(readyToOffer(t(), "follow-up")).toBe(false);
    for (let i = 0; i < TRUST_AFTER; i++) t().approve("follow-up");
    expect(readyToOffer(t(), "follow-up")).toBe(true);
    t().handle("follow-up", true);
    expect(readyToOffer(t(), "follow-up")).toBe(false);
  });

  it("does only what it was trusted with, shows it, and can be taken back", () => {
    const kinds = new Set(waiting().map((c: Chore) => c.kind));
    expect(kinds.size).toBeGreaterThan(1);
    useTrustStore.getState().handle("follow-up", true);
    startDay();
    expect(D().phase).toBe("receipts");
    expect(D().alone.length).toBeGreaterThan(0);
    expect(D().alone.every((c) => c.kind === "follow-up")).toBe(true);
    expect(D().queue.some((c) => c.kind === "follow-up")).toBe(false);
    for (const c of D().alone) expect(view(c.accountId).daysSince).toBe(0);
    askAgain();
    expect(useTrustStore.getState().handles).toEqual([]);
    expect(D().phase).toBe("letter");
  });

  it("is remembered on this device, and starts at nothing if the memory is spoiled", async () => {
    const box = new Map<string, string>();
    const localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
    const fresh = async () => {
      vi.resetModules();
      return (await import("@/store/useTrustStore")).useTrustStore;
    };
    vi.stubGlobal("window", { localStorage });
    try {
      (await fresh()).getState().handle("meeting", true);
      expect((await fresh()).getState().handles).toEqual(["meeting"]);
      box.set([...box.keys()][0], "{not json");
      expect((await fresh()).getState().handles).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});

describe("what the tour says it did", () => {
  it.each(PRESETS.map((p) => p.profile.id))("%s: one answered note really does bring the account back", (id) => {
    load(id);
    const { rescue } = demoPlan().tour!;
    applyDemoStep(MOVIE_SCENES.findIndex((sc) => sc.id === "letter"));
    const cold = view(rescue.accountId).health.score;
    answerTour(true);
    MOVIE_SCENES[S().demo.step].cue!.run(demoPlan());
    expect(view(rescue.accountId).health.score).toBeGreaterThan(cold);
    expect(["healthy", "thriving"]).toContain(view(rescue.accountId).health.band);
    S().exitDemo();
  });
});

describe("the light while the falcon leads", () => {
  it("turns the sky the short way to slanting morning or afternoon sun, whatever the season's clock", () => {
    expect((7 + guideOffsetHours(7)) % 24).toBeCloseTo(GUIDE_HOURS.morning);
    expect((19 + guideOffsetHours(19)) % 24).toBeCloseTo(GUIDE_HOURS.afternoon);
    const rng = createRng(7);
    for (let i = 0; i < 200; i++) {
      const hour = rng.next() * 24;
      const dst = i % 2;
      const d = guideOffsetHours(hour, dst);
      const solar = (hour + d - dst + 48) % 24;
      expect(Math.abs(d)).toBeLessThanOrEqual(12);
      const sun = celestial({ dayOfYear: SEASON_DAY!, solarHours: solar, moonAge: 0 }).sunElevation;
      expect((sun * 180) / Math.PI).toBeGreaterThan(20);
      expect((sun * 180) / Math.PI).toBeLessThan(30);
    }
  });

  const at = (solarHours: number, weather = WEATHER.clear) => composeSky(celestial({ dayOfYear: SEASON_DAY!, solarHours, moonAge: 3 }), weather, sky);

  it("keeps the sun well ahead of the shade on a clear day, and not under cloud", () => {
    for (const hour of [8.2, 12, 16, 17]) {
      const s = at(hour);
      expect(s.lightIntensity / s.hemiIntensity).toBeGreaterThan(4);
    }
    const cloudy = at(12, WEATHER.overcast);
    expect(cloudy.lightIntensity / cloudy.hemiIntensity).toBeLessThan(2);
  });

  it("turns lit leaves toward gold as the sun drops, and leaves moonlight plain", () => {
    const noon = updateSunlitLeaf(52, 0).clone();
    const evening = updateSunlitLeaf(8, 0).clone();
    expect(evening.x / evening.y).toBeGreaterThan(noon.x / noon.y);
    expect(updateSunlitLeaf(-20, 1).toArray()).toEqual([1, 1, 1]);
  });
});
