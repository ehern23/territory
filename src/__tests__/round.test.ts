import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_TERRITORY, PRESETS, presetById, resolveTerritory } from "@/data/profiles";
import { checkDraft, followupFacts, followupPrompt } from "@/domain/followup";
import { exampleDraft, planRound, type RoundPlan } from "@/domain/round";
import { ROUND_BEATS, ROUND_ORDER, answerLetter, answerTrust, endRound, goTo, nextBeat, startRound } from "@/components/round/script";
import { buildAccountView } from "@/store/selectors";
import { useRoundStore } from "@/store/useRoundStore";
import { useSkyStore } from "@/store/useSkyStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { lakeDrop, shoreline } from "@/three/round/lakeLevel";
import { GENESIS_BOOT_SCRIPT, planGenesis } from "@/three/genesis/timeline";

const TERRITORIES = [DEFAULT_TERRITORY, ...PRESETS.map((p) => resolveTerritory(p.profile))];
const plan = (id: string) => {
  const t = resolveTerritory(presetById(id)!.profile);
  return planRound(t.territory, t.commercial)!;
};
const T = () => useTerritoryStore.getState();
const R = () => useRoundStore.getState();
const health = (id: string) => buildAccountView(T(), id)!.health;

describe("the round's plan", () => {
  it.each(TERRITORIES.map((t) => [t.profile.id, t] as const))("%s has a story that reads true", (_, t) => {
    const r = planRound(t.territory, t.commercial) as RoundPlan;
    expect(r).not.toBeNull();
    // Someone who knows the seller, at an account quiet long enough for its tree to show it.
    expect(r.rescue.days).toBeGreaterThanOrEqual(20);
    expect(r.rescue.contact.first).not.toBe("");
    expect(r.rescue.contact.cares).not.toMatch(/Generated/);
    expect(r.rescue.accountId).not.toBe(r.win.accountId);
    expect(r.sent[0].accountId).toBe(r.rescue.accountId);
    expect(new Set(r.sent.map((s) => s.accountId)).size).toBe(r.sent.length);
    expect(r.sent.some((s) => s.accountId === r.win.accountId)).toBe(false);
    // "You just passed it" has to be true: behind the line before the deal, ahead of it after, short of the whole quota.
    expect(r.quota.before).toBeLessThan(r.quota.pace);
    expect(r.quota.after).toBeGreaterThan(r.quota.pace);
    expect(r.quota.after).toBeLessThan(r.quota.target);
  });

  it("is the same every time", () => {
    expect(plan("anthropic")).toEqual(plan("anthropic"));
  });
});

describe("the follow-up", () => {
  const rescue = plan("baseten").rescue;

  it("has a built-in letter whose every marked phrase is really in it", () => {
    for (const t of TERRITORIES) {
      const d = exampleDraft(planRound(t.territory, t.commercial)!.rescue);
      expect(d.by).toBe("example");
      for (const f of d.facts) expect(d.paragraphs.join(" ")).toContain(f.phrase);
    }
  });

  it("tells Claude only what it may use, and keeps the seller's notes private", () => {
    const p = followupPrompt(rescue, presetById("baseten")!.profile);
    expect(p.user).toContain("Viggo");
    expect(Object.keys(followupFacts(rescue))).toEqual(["quiet", "deal", "cares", "next"]);
    expect(p.system).toMatch(/never quote them/);
  });

  const good = {
    subject: "A small test for localization",
    paragraphs: ["It has been about a month since we talked about localization models.", "Would a short test on one workload be worth 20 minutes next week?"],
    facts: [
      { phrase: "about a month", fact: "quiet" },
      { phrase: "one workload", fact: "next" },
      { phrase: "words that are not there", fact: "deal" },
      { phrase: "20 minutes", fact: "made-up" },
    ],
  };

  it("keeps only marks it can stand behind", () => {
    const d = checkDraft(good, rescue)!;
    expect(d.by).toBe("claude");
    expect(d.facts.map((f) => f.phrase)).toEqual(["about a month", "one workload"]);
  });

  it.each([
    ["a price", { paragraphs: ["We could start this for $20,000 and see how the first workload performs for your team over there."] }],
    ["a blank to fill", { paragraphs: ["It has been a while since we spoke about this, so I wanted to write to you, [Name], about a test."] }],
    ["a link", { paragraphs: ["It has been a while since we spoke about this test, so please see https://example.com for the plan today."] }],
    ["an essay", { paragraphs: [Array.from({ length: 140 }, () => "word").join(" ")] }],
    ["nothing", { paragraphs: [] }],
  ])("drops a letter with %s", (_, patch) => {
    expect(checkDraft({ ...good, ...patch }, rescue)).toBeNull();
  });
});

describe("telling the round", () => {
  beforeEach(() => {
    endRound();
    T().loadProfile(presetById("baseten")!.profile, null, { persist: false, announce: false });
  });

  it("runs from a first Monday to a finished one, and asks only three things", () => {
    expect(ROUND_ORDER[0]).toBe("monday");
    expect(ROUND_ORDER.at(-1)).toBe("tended");
    expect(new Set(ROUND_ORDER).size).toBe(Object.keys(ROUND_BEATS).length);
    expect(ROUND_ORDER.filter((id) => !ROUND_BEATS[id].seconds && ROUND_BEATS[id].next)).toEqual(["plate", "ask", "human"]);
    const talking = ROUND_ORDER.reduce((s, id) => s + (ROUND_BEATS[id].seconds ?? 0), 0);
    expect(talking).toBeLessThan(65);
  });

  it("greens the tree a little for a draft, and fully only once someone replies", () => {
    expect(startRound()).toBe(true);
    const id = R().plan!.rescue.accountId;
    const quiet = health(id).score;
    answerLetter(true);
    ROUND_BEATS.saved.cue!.run(R().plan!);
    const drafted = health(id).score;
    expect(drafted).toBeGreaterThan(quiet);
    expect(health(id).band).not.toBe("thriving");
    goTo("ask");
    answerTrust(true);
    ROUND_BEATS.month.cue!.run(R().plan!);
    expect(health(id).score).toBeGreaterThan(drafted + 10);
  });

  it("takes no for an answer, twice", () => {
    startRound();
    const id = R().plan!.rescue.accountId;
    const quiet = health(id).score;
    answerLetter(false);
    ROUND_BEATS.saved.cue!.run(R().plan!);
    expect(health(id).score).toBe(quiet);
    expect(ROUND_BEATS.saved.say(R().plan!, { name: "", approved: false, trusted: false }).line).toBe("Not today, then.");
    goTo("ask");
    answerTrust(false);
    expect(ROUND_BEATS.done.say(R().plan!, { name: "", approved: false, trusted: false }).line).toBe("You approved every one.");
  });

  it("picks the fruit, then raises the lake past the line", () => {
    startRound();
    const p = R().plan!;
    expect(R().booked).toBeLessThan(R().pace);
    goTo("win");
    ROUND_BEATS.win.cue!.run(p);
    expect(R().harvested).toBe(p.win.dealId);
    nextBeat();
    ROUND_BEATS.rise.cue!.run(p);
    expect(R().booked).toBeGreaterThan(R().pace);
  });

  it("hands everything back as it found it, however it ends", () => {
    useSkyStore.setState({ timeMode: "live", manualHours: 12, weatherMode: "auto" });
    T().runActivity(T().accounts[2].id, "exec-meeting");
    const before = { prospects: T().prospectsById, days: T().daysSince, activities: T().activities };
    startRound();
    expect(T().demo.active).toBe(true);
    expect(T().tour).toBe("round");
    ROUND_BEATS.month.cue!.run(R().plan!);
    startRound(); // "Again" must not lose what was set aside the first time.
    endRound();
    expect(T().demo.active).toBe(false);
    expect(T().prospectsById).toBe(before.prospects);
    expect(T().daysSince).toBe(before.days);
    expect(T().activities).toBe(before.activities);
    expect(useSkyStore.getState()).toMatchObject({ timeMode: "live", manualHours: 12, weatherMode: "auto" });
    expect(R().active).toBe(false);
  });

  it("leaves the demo film its own tour", () => {
    T().startDemo();
    expect(T().tour).toBe("film");
    T().exitDemo();
  });

  it("opens on its own first frame rather than the genesis", () => {
    expect(planGenesis({ flag: null, settle: false, reducedMotion: false, seen: false, round: true })).toBe("off");
    expect(planGenesis({ flag: null, settle: false, reducedMotion: false, seen: false })).toBe("full");
    expect(GENESIS_BOOT_SCRIPT).toContain('q.has("round")');
  });
});

describe("the lake", () => {
  it("is full at quota and lower the less is booked", () => {
    expect(lakeDrop(1)).toBe(0);
    expect(lakeDrop(0.2)).toBeGreaterThan(lakeDrop(0.6));
  });
  it("draws the line wider the more should be booked", () => {
    const size = (share: number) => {
      const s = shoreline(share, 48);
      const cx = s.reduce((a, p) => a + p.x, 0) / s.length;
      const cz = s.reduce((a, p) => a + p.z, 0) / s.length;
      return s.reduce((a, p) => a + Math.hypot(p.x - cx, p.z - cz), 0) / s.length;
    };
    expect(size(0.8)).toBeGreaterThan(size(0.3) + 5);
  });
});
