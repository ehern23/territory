import { beforeEach, describe, expect, it } from "vitest";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { buildAccountView, summarize } from "@/store/selectors";
import { LAST_SCENE, MOVIE_KEY, MOVIE_SCENES, MOVIE_SECONDS, advanceDemo, applyDemoStep, demoPlan, taughtBy } from "@/components/demo/script";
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
    expect(taughtBy(0)).toEqual([]);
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
    applyDemoStep(at("cold"));
    const healthy = view("jpmc").health.score;
    MOVIE_SCENES[at("cold")].cue!.run(demoPlan());
    expect(view("jpmc").health.score).toBeLessThan(healthy - 40);
    expect(S().pulses.at(-1)?.kind).toBe("wither");

    advanceDemo();
    const before = view("jpmc").pipeline.open;
    MOVIE_SCENES[at("meeting")].cue!.run(demoPlan());
    expect(view("jpmc").health.score).toBeGreaterThan(healthy - 20);
    expect(view("jpmc").opportunities.find((o) => o.opportunity.id === "jpmc.opp.dx-standard")?.maturity).not.toBeNull();
    expect(view("jpmc").pipeline.open).toBeGreaterThan(before);

    advanceDemo();
    const bud = view("jpmc").opportunities.find((o) => o.opportunity.id === "jpmc.opp.dx-standard")!.strength;
    MOVIE_SCENES[at("fruit")].cue!.run(demoPlan());
    expect(view("jpmc").opportunities.find((o) => o.opportunity.id === "jpmc.opp.dx-standard")!.strength).toBeGreaterThan(bud);
    expect(S().pulses.some((p) => p.kind === "fruit")).toBe(true);

    advanceDemo();
    MOVIE_SCENES[at("signal")].cue!.run(demoPlan());
    expect(S().businessUnitsById["jpmc.awm"].status).toBe("reactivating");

    advanceDemo();
    expect(S().mode).toBe("forest");
    MOVIE_SCENES[at("forest")].cue!.run(demoPlan());
    expect(S().filter).toBe("attention");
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
    applyDemoStep(at("canopy"));
    applyDemoStep(at("signal"));
    S().setDemoPaused(true);
    S().exitDemo();
    data().forEach((d, i) => expect(d).toBe(mine[i]));
    expect(territory()).toBe(before);
    expect(S().demoPaused).toBe(false);
    expect(S().notices).toEqual([]);
  });
});
