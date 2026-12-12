import { beforeEach, describe, expect, it } from "vitest";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { buildAccountView, summarize } from "@/store/selectors";
import { LAST_SCENE, MOVIE_KEY, MOVIE_SCENES, MOVIE_SECONDS, advanceDemo, answerTour, applyDemoStep, demoPlan, sentThisWeek, taughtBy } from "@/components/demo/script";
import { useTourStore } from "@/store/useTourStore";
import { useTrustStore } from "@/store/useTrustStore";
import { presetById } from "@/data/profiles";

const S = () => useTerritoryStore.getState();
const view = (id: string) => buildAccountView(S(), id)!;

// These cases use the hand-built Vercel territory's flagship, JPMorganChase.
beforeEach(() => {
  if (S().profile.id !== "vercel") S().loadProfile(presetById("vercel")!.profile, null, { persist: false, announce: false });
  S().resetDemo();
});

describe("territory store", () => {
  it("withers an account when it is neglected", () => {
    const before = view("jpmc").health.score;
    S().simulateNeglect("jpmc", 75);
    expect(view("jpmc").health.score).toBeLessThan(before - 40);
  });

  it("forms a new opportunity from an executive meeting", () => {
    const before = view("jpmc").pipeline.open;
    S().runActivity("jpmc", "exec-meeting");
    const after = view("jpmc");
    expect(after.daysSince).toBe(0);
    expect(after.opportunities.find((o) => o.opportunity.id === "jpmc.opp.dx-standard")?.maturity).not.toBeNull();
    expect(after.pipeline.open).toBeGreaterThan(before);
  });

  it("advances the opportunity when the deal is multithreaded", () => {
    S().runActivity("jpmc", "exec-meeting");
    const bud = view("jpmc").opportunities.find((o) => o.opportunity.id === "jpmc.opp.dx-standard")!.strength;
    S().runActivity("jpmc", "multithread");
    const grown = view("jpmc").opportunities.find((o) => o.opportunity.id === "jpmc.opp.dx-standard")!.strength;
    expect(grown).toBeGreaterThan(bud);
  });

  it("reactivates a dormant business unit on a simulated trigger", () => {
    S().simulateTrigger("jpmc.awm");
    expect(S().businessUnitsById["jpmc.awm"].status).toBe("reactivating");
  });

  it("resets to the starting territory", () => {
    const initial = summarize(S().accounts.map((a) => view(a.id)));
    S().simulateNeglect("ford", 30);
    S().runActivity("jpmc", "multithread");
    S().resetDemo();
    const again = summarize(S().accounts.map((a) => view(a.id)));
    expect(again.health).toBe(initial.health);
    expect(again.pipeline).toBe(initial.pipeline);
  });

  it("ranks priorities with the coldest, most valuable accounts first", () => {
    const s = summarize(S().accounts.map((a) => view(a.id)));
    expect(s.priorities[0].accountId).toBe("ford");
    expect(s.attention).toBeGreaterThan(0);
  });
});

describe("demo film", () => {
  const at = (id: string) => MOVIE_SCENES.findIndex((sc) => sc.id === id);
  const territory = () => JSON.stringify(summarize(S().accounts.map((a) => view(a.id))));
  /** The data the film is allowed to borrow, by reference. */
  const data = () => {
    const s = S();
    return [s.prospectsById, s.businessUnitsById, s.signals, s.activities, s.daysSince, s.undoStack];
  };

  it("is a short film: 45 to 90 seconds, every cue inside its scene", () => {
    expect(MOVIE_SECONDS).toBeGreaterThanOrEqual(45);
    expect(MOVIE_SECONDS).toBeLessThanOrEqual(90);
    for (const scene of MOVIE_SCENES) {
      // Room to see the forest before the change, and to watch it afterwards.
      if (scene.cue) {
        expect(scene.cue.at).toBeGreaterThanOrEqual(2);
        expect(scene.seconds - scene.cue.at).toBeGreaterThanOrEqual(4);
      }
      expect(Boolean(scene.after)).toBe(Boolean(scene.cue));
    }
    expect(new Set(MOVIE_SCENES.map((sc) => sc.id)).size).toBe(MOVIE_SCENES.length);
  });

  it("teaches the whole key, one idea at a time", () => {
    for (let i = 1; i < MOVIE_SCENES.length; i++) expect(taughtBy(i).length - taughtBy(i - 1).length).toBeLessThanOrEqual(1);
    expect(taughtBy(0)).toEqual([MOVIE_KEY[0].id]);
    expect(taughtBy(LAST_SCENE)).toEqual(MOVIE_KEY.map((k) => k.id));
  });

  it("replays every scene deterministically", () => {
    for (let i = 0; i < MOVIE_SCENES.length; i++) {
      applyDemoStep(i);
      const first = territory();
      applyDemoStep(i);
      expect(territory()).toBe(first);
      expect(S().demo).toEqual({ active: true, step: i });
      expect(S().demoPaused).toBe(false);
    }
  });

  it("reads the same played straight through as jumped to", () => {
    applyDemoStep(0);
    for (let i = 0; i < LAST_SCENE; i++) {
      MOVIE_SCENES[i].cue?.run(demoPlan());
      advanceDemo();
      const played = territory();
      const view_ = [S().mode, S().activeAccountId, S().focusBusinessUnitId, S().filter];
      applyDemoStep(i + 1);
      expect(territory()).toBe(played);
      expect([S().mode, S().activeAccountId, S().focusBusinessUnitId, S().filter]).toEqual(view_);
    }
    advanceDemo();
    expect(S().demo.step).toBe(LAST_SCENE);
  });

  it("makes the forest answer the business", () => {
    const { rescue, deal } = demoPlan().tour!;

    applyDemoStep(at("branches"));
    MOVIE_SCENES[at("branches")].cue!.run(demoPlan());
    expect(S().focusBusinessUnitId).toBe(demoPlan().branchUnitId);

    // The quiet tree is quiet in the data, not only in the words.
    applyDemoStep(at("quiet"));
    expect(S().activeAccountId).toBe(rescue.accountId);
    MOVIE_SCENES[at("quiet")].cue!.run(demoPlan());
    expect(S().pulses.at(-1)?.kind).toBe("wither");
    const cold = view(rescue.accountId).health.score;

    // A yes is what brings the leaves back, and only once the letter lands.
    applyDemoStep(at("letter"));
    answerTour(true);
    applyDemoStep(at("sent"));
    expect(view(rescue.accountId).health.score).toBe(cold);
    MOVIE_SCENES[at("sent")].cue!.run(demoPlan());
    expect(view(rescue.accountId).health.score).toBeGreaterThan(cold + 15);
    expect(["healthy", "thriving"]).toContain(view(rescue.accountId).health.band);

    applyDemoStep(at("fruit"));
    const ripeness = () => view(deal.accountId).opportunities.find((o) => o.opportunity.id === deal.dealId)!;
    const before = ripeness().maturity;
    MOVIE_SCENES[at("fruit")].cue!.run(demoPlan());
    expect(ripeness().maturity).not.toBe(before);
    expect(S().pulses.some((p) => p.kind === "fruit")).toBe(true);

    applyDemoStep(LAST_SCENE);
    expect(S().mode).toBe("forest");
    expect(S().filter).toBe("attention");
  });

  it("sends nothing the viewer said no to", () => {
    const { rescue } = demoPlan().tour!;
    applyDemoStep(at("letter"));
    const cold = view(rescue.accountId).health.score;
    answerTour(false);
    applyDemoStep(at("sent"));
    MOVIE_SCENES[at("sent")].cue!.run(demoPlan());
    expect(view(rescue.accountId).health.score).toBe(cold);
    // …and it is not among the receipts either.
    expect(sentThisWeek(demoPlan(), false).map((x) => x.accountId)).not.toContain(rescue.accountId);
    expect(sentThisWeek(demoPlan(), true).map((x) => x.accountId)).toContain(rescue.accountId);
    applyDemoStep(at("receipts"));
    MOVIE_SCENES[at("receipts")].cue!.run(demoPlan());
    expect(view(rescue.accountId).health.score).toBe(cold);
    S().exitDemo();
  });

  it("asks twice, and only a yes hands anything over", () => {
    expect(MOVIE_SCENES.filter((sc) => sc.asks).map((sc) => sc.asks)).toEqual(["letter", "trust"]);
    useTrustStore.setState({ yes: {}, declinedAt: {}, handles: [] });
    applyDemoStep(at("trust"));
    answerTour(false);
    expect(useTourStore.getState().trusted).toBe(false);
    expect(useTrustStore.getState().handles).toEqual([]);
    applyDemoStep(at("trust"));
    answerTour(true);
    expect(useTrustStore.getState().handles).toEqual(["follow-up"]);
    useTrustStore.setState({ yes: {}, declinedAt: {}, handles: [] });
    S().exitDemo();
    // Pressing play again starts with nothing answered.
    applyDemoStep(0);
    expect([useTourStore.getState().approved, useTourStore.getState().trusted]).toEqual([null, null]);
    S().exitDemo();
  });

  it("leaves the territory exactly as the viewer had it", () => {
    // The viewer has been working the territory before pressing play.
    S().simulateNeglect("ford", 30);
    S().runActivity("walmart", "discovery-call");
    S().simulateTrigger("jpmc.awm");
    S().runActivity("jpmc", "exec-meeting");
    const mine = data();
    const before = territory();
    expect(S().undoStack.length).toBeGreaterThan(0);

    // Straight through to the end: the last scene already shows their own territory.
    applyDemoStep(0);
    expect(territory()).not.toBe(before);
    for (let i = 0; i < LAST_SCENE; i++) {
      MOVIE_SCENES[i].cue?.run(demoPlan());
      advanceDemo();
    }
    expect(territory()).toBe(before);
    S().exitDemo();
    data().forEach((d, i) => expect(d).toBe(mine[i]));
    expect(S().demo.active).toBe(false);
    expect(S().demoRestore).toBeNull();
    expect([S().mode, S().filter, S().activeAccountId]).toEqual(["forest", "all", null]);

    // Left half-way, after scrubbing about.
    applyDemoStep(at("fruit"));
    MOVIE_SCENES[at("fruit")].cue!.run(demoPlan());
    applyDemoStep(at("quiet"));
    applyDemoStep(at("receipts"));
    S().setDemoPaused(true);
    S().exitDemo();
    data().forEach((d, i) => expect(d).toBe(mine[i]));
    expect(territory()).toBe(before);
    expect(S().demoPaused).toBe(false);
    expect(S().notices).toEqual([]);
  });
});
