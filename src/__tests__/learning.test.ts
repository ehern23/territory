import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { accept, confidence, decline, FLOOR, judge, learner, learningSchema, NO_LEARNING, notes, outcomeOf, propose, readEdit, rulesOf, settled, START, unheard, CEILING, type Learning, type Suggestion } from "@/domain/learning";
import { DEFAULT_RULES, GREETINGS, MIX_KINDS, MOST_OF, OPENINGS, SIGNOFFS, WAITS, mostOf, openingFor, type Rules } from "@/domain/rules";
import { MARKETS, practise } from "@/domain/practice";
import { planDay } from "@/domain/day";
import { editDraft, followUpDraft, inVoice, letterText } from "@/domain/letter";
import { answerChore, dayInput, endDay, startDay, useDayStore, waiting } from "@/store/useDayStore";
import { answerProposal, attachLearning, forgetEverything, recordOutcome, reviewDue, settledLog, takeBack, useLearningStore } from "@/store/useLearningStore";
import { useTrustStore } from "@/store/useTrustStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { DEFAULT_PROFILE, PRESETS, presetById } from "@/data/profiles";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 9, 5, 9);
const S = () => useTerritoryStore.getState();
const load = (id: string) => S().loadProfile(presetById(id)!.profile, null, { persist: false, announce: false });

let n = 0;
const letter = (over: Partial<Suggestion> = {}): Suggestion => ({ id: `s${n++}`, at: T0 + n * 60_000, kind: "follow-up", account: "a", person: "p", days: 12, answer: "yes", ...over });
/** Follow-ups where one wording is answered far more often, spread evenly through time. */
const lopsided = (count: number, good = 1): Suggestion[] =>
  Array.from({ length: count }, (_, i) => letter({ opening: i % 3, outcome: (i % 3 === good ? i % 4 !== 0 : i % 10 === 0) ? "reply" : "none" }));
const withLog = (suggestions: Suggestion[], over: Partial<Learning> = {}): Learning => ({ ...NO_LEARNING, suggestions, ...over });
const later = (log: Learning) => Math.max(T0, ...log.suggestions.map((s) => s.at)) + 1;

describe("the rules a morning may follow", () => {
  it("are the built-in ones until the seller says otherwise", () => {
    expect(rulesOf(NO_LEARNING)).toEqual(DEFAULT_RULES);
    load("vercel");
    const input = dayInput(S(), {}, "2026-10-05");
    expect(planDay({ ...input, rules: DEFAULT_RULES })).toEqual(planDay(input));
  });

  it("give every wording an even turn, and never stop trying the others", () => {
    const seen = (opening: number | null) => {
      const count = [0, 0, 0];
      for (let d = 0; d < 300; d++) for (let i = 0; i < 2; i++) count[openingFor({ opening }, `s:${d}`, i)]++;
      return count.map((c) => c / 600);
    };
    for (const share of seen(null)) expect(share).toBeCloseTo(1 / 3, 1);
    const [first, second, third] = seen(1);
    expect(second).toBeCloseTo(2 / 3, 1);
    expect(Math.min(first, third)).toBeGreaterThan(0.08);
    const none = { most: { ...DEFAULT_RULES.most, hello: 0 } };
    const days = Array.from({ length: 300 }, (_, d) => mostOf(none, "hello", `s:${d}`));
    expect(days.reduce((a, b) => a + b, 0) / 300).toBeCloseTo(1 / 3, 1);
  });

  it.each(PRESETS.map((p) => p.profile.id))("%s: whatever is learned, a morning is still a short list of sound letters", (id) => {
    load(id);
    const some: Rules[] = [];
    for (const opening of [null, 0, 1, 2])
      for (const followUpAfter of WAITS)
        for (const short of [false, true]) {
          const i = some.length;
          some.push({
            opening,
            followUpAfter,
            short,
            most: Object.fromEntries(MIX_KINDS.map((k, j) => [k, (i + j) % (MOST_OF[k] + 1)])) as Rules["most"],
            greeting: GREETINGS[i % GREETINGS.length],
            signoff: ["", ...SIGNOFFS][i % (SIGNOFFS.length + 1)],
          });
        }
    for (const [i, rules] of some.entries()) {
      const chores = planDay({ ...dayInput(S(), {}, `2026-10-${String((i % 28) + 1).padStart(2, "0")}`), rules });
      expect(chores.length).toBeLessThanOrEqual(6);
      expect(new Set(chores.map((c) => c.accountId)).size).toBe(chores.length);
      for (const c of chores) {
        const text = letterText(c.draft, c.contact.first, "Ana");
        expect(text.startsWith(`${rules.greeting} ${c.contact.first},`)).toBe(true);
        expect(text.endsWith(rules.signoff ? `\n\n${rules.signoff},\nAna` : "\n\nAna")).toBe(true);
        for (const f of c.draft.facts) expect(text).toContain(f.phrase);
        expect(text).not.toMatch(/undefined|NaN|null/);
      }
    }
  });

  it("keeps a short letter whole, and tells the truth about a week", () => {
    const about = { accountName: "Ford", dealName: "Edge", days: 8 };
    OPENINGS.forEach((_, i) => {
      const [long, short] = [false, true].map((s) => letterText(followUpDraft(about, i, s), "Ana", "Bo"));
      expect(short.length).toBeLessThan(long.length * 0.85);
      expect(short).toContain("about a week");
      expect(short).toContain("?");
    });
  });
});

describe("what is remembered", () => {
  const draft = followUpDraft({ accountName: "Ford", dealName: "Edge", days: 12 });
  it("reads what an edit did, and keeps none of its words", () => {
    const edited = editDraft(draft, "Priya", "Ana", { subject: "x", text: "Hey Priya,\n\nMy private number is 555.\n\nCheers,\nAna" });
    const edit = readEdit(edited, "Priya", "Ana")!;
    expect(edit).toMatchObject({ greeting: "Hey", signoff: "Cheers" });
    expect(edit.cut).toBeGreaterThan(0.5);
    expect(JSON.stringify(edit)).not.toMatch(/Priya|555|Ana/);
    expect(readEdit(draft, "Priya", "Ana")).toBeUndefined();
    // A greeting that isn't on the list is ignored rather than kept.
    expect(readEdit({ ...draft, edited: "Yo Priya\n\nHello" }, "Priya", "Ana")!.greeting).toBeUndefined();
    // Learned manners survive a round trip through the editor.
    const mine = inVoice(draft, { greeting: "Hey", signoff: "Best" });
    expect(editDraft(mine, "Priya", "Ana", { subject: mine.subject, text: letterText(mine, "Priya", "Ana") })).toEqual(mine);
  });

  it("takes the seller's word first, then the journal, and never treats silence as a no", () => {
    const s = letter({ at: T0, person: "p1" });
    const said = (status: "engaged" | "meeting", at: number, person = "p1") => ({ id: `${at}`, at, action: { type: "status" as const, person, status } });
    expect(outcomeOf(s)).toBeUndefined();
    expect(outcomeOf(s, [said("engaged", T0 + DAY)])).toBe("reply");
    expect(outcomeOf(s, [said("engaged", T0 + DAY), said("meeting", T0 + 2 * DAY)])).toBe("meeting");
    expect(outcomeOf(s, [said("engaged", T0 - 1), said("engaged", T0 + 15 * DAY), said("meeting", T0 + DAY, "p2")])).toBeUndefined();
    expect(outcomeOf({ ...s, outcome: "none" }, [said("meeting", T0 + DAY)])).toBe("none");
    expect(outcomeOf({ ...s, answer: "no" }, [said("meeting", T0 + DAY)])).toBeUndefined();
    expect(unheard(withLog([s]), T0 + 2 * DAY)).toHaveLength(1);
    expect(unheard(withLog([s]), T0 + 3600_000)).toHaveLength(0);
  });
});

describe("the first loop: one change at a time", () => {
  it("says nothing without enough results, or while results are missing", () => {
    expect(propose(NO_LEARNING, T0)).toBeNull();
    const few = withLog(lopsided(30));
    expect(propose(few, later(few))).toBeNull();
    const silent = withLog(lopsided(150).map((s) => ({ ...s, outcome: undefined })));
    expect(propose(silent, later(silent))).toBeNull();
  });

  it("finds the wording that is answered most, and changes nothing until told to", () => {
    const log = withLog(lopsided(150));
    const p = propose(log, later(log))!;
    expect(p).toMatchObject({ key: "opening:1", patch: { opening: 1 } });
    expect(p.expected).toBeGreaterThan(0);
    expect(rulesOf(log)).toEqual(DEFAULT_RULES);
    const agreed = accept(log, p, later(log));
    expect(rulesOf(agreed).opening).toBe(1);
    expect(learningSchema.parse(JSON.parse(JSON.stringify(agreed)))).toEqual(agreed);
    // One at a time: nothing else until this one has been checked.
    expect(judge(agreed.changes[0], agreed).verdict).toBe("watching");
    expect(propose(agreed, later(log) + 1)).toBeNull();
  });

  it("ignores a pattern that has gone from the newest results", () => {
    const old = lopsided(120);
    const flipped = lopsided(60, 0).map((s) => ({ ...s, outcome: s.opening === 1 ? ("none" as const) : ("reply" as const) }));
    const log = withLog([...old, ...flipped]);
    expect(propose(log, later(log))?.key).not.toBe("opening:1");
  });

  it("does not ask again for two months after a no", () => {
    const log = withLog(lopsided(150));
    const now = later(log);
    const no = decline(log, propose(log, now)!, now);
    expect(propose(no, now + DAY)?.key).not.toBe("opening:1");
    expect(propose(no, now + 61 * DAY)?.key).toBe("opening:1");
  });

  it("picks up what the seller keeps doing by hand, and only that", () => {
    const hey = (count: number, alone?: true) => withLog(Array.from({ length: 8 }, (_, i) => letter({ alone, ...(i < count && { edit: { cut: 0, greeting: "Hey" as const } }) })));
    expect(propose(hey(4), later(hey(4)))).toBeNull();
    expect(propose(hey(6), later(hey(6)))).toMatchObject({ key: "greeting:Hey", patch: { greeting: "Hey" } });
    // Letters sent under standing permission say nothing about taste.
    expect(propose(hey(8, true), T0 + DAY)).toBeNull();
    const cut = withLog(Array.from({ length: 8 }, () => letter({ edit: { cut: 0.4 } })));
    expect(propose(cut, later(cut))?.patch).toEqual({ short: true });
    const skipped = withLog(Array.from({ length: 10 }, (_, i) => letter({ kind: "hello", answer: i ? "no" : "yes" })));
    expect(propose(skipped, later(skipped))?.patch).toEqual({ most: { hello: 0 } });
  });
});

describe("the second loop: checking its own changes", () => {
  const agreed = () => {
    const log = withLog(lopsided(150));
    return accept(log, propose(log, later(log))!, later(log));
  };
  const after = (log: Learning, good: number, count: number): Learning => {
    const at = log.changes[0].at;
    return { ...log, suggestions: [...log.suggestions, ...lopsided(count, good).map((s, i) => ({ ...s, at: at + (i + 1) * 60_000 }))] };
  };

  it("sees a change work, and trusts itself a little more", () => {
    const log = after(agreed(), 1, 90);
    expect(judge(log.changes[0], log).verdict).toBe("helped");
    const self = learner(log);
    expect(self.bar).toBeLessThan(START);
    expect(self.bar).toBeGreaterThanOrEqual(FLOOR);
  });

  it("offers to take back a change that didn't, and asks more of itself next time", () => {
    const log = after(agreed(), 0, 90);
    expect(judge(log.changes[0], log).verdict).toBe("didnt");
    const now = Math.max(...log.suggestions.map((s) => s.at)) + 1;
    const p = propose(log, now)!;
    expect(p.undoes).toBe(log.changes[0].id);
    const back = accept(log, p, now);
    expect(rulesOf(back)).toEqual(DEFAULT_RULES);
    const self = learner(back);
    expect([self.didnt, self.helped]).toEqual([1, 0]);
    expect(self.bar).toBeGreaterThan(START);
    expect(self.bar).toBeLessThanOrEqual(CEILING);
    expect(self.belief).toBeLessThan(1);
  });

  it("never lowers its own bar past the floor, however well things go", () => {
    const many = agreed();
    const good = after(many, 1, 90);
    const log = { ...good, changes: Array.from({ length: 12 }, (_, i) => ({ ...good.changes[0], id: `c${i}` })) };
    expect(learner(log).helped).toBe(12);
    expect(learner(log).bar).toBeCloseTo(FLOOR, 10);
  });

  it("compares small numbers cautiously", () => {
    expect(confidence({ n: 0, worked: 0 }, { n: 0, worked: 0 })).toBeCloseTo(0.5, 3);
    expect(confidence({ n: 3, worked: 3 }, { n: 3, worked: 0 })).toBeLessThan(START);
    expect(confidence({ n: 60, worked: 40 }, { n: 60, worked: 10 })).toBeGreaterThan(0.999);
  });
});

describe("practice years", () => {
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const years = (world: keyof typeof MARKETS, learn = true) => Array.from({ length: 40 }, (_, i) => practise({ seed: 900 + i, weeks: 52, market: MARKETS[world], learn }));

  it("finds what is there: more letters are answered than with the rules left alone", () => {
    const last = (rs: ReturnType<typeof years>) => mean(rs.map((r) => mean(r.weeks.slice(-8).map((w) => w.rate))));
    expect(last(years("wording")) - last(years("wording", false))).toBeGreaterThan(0.04);
  });

  it("mostly leaves alone what isn't", () => {
    const fooled = years("nothing").filter((r) => r.changes.length > 0).length;
    expect(fooled / 40).toBeLessThan(0.35);
  });

  it("is the same year every time", () => {
    const one = () => practise({ seed: 5, weeks: 20, market: MARKETS.wording });
    expect(one()).toEqual(one());
  });
});

describe("in the app", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { data, port: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) } };
  };
  let off = () => {};
  const attach = (preview = false, m = memory()) => {
    off();
    off = attachLearning(preview, () => m.port);
    return m;
  };
  const log = () => useLearningStore.getState().log;
  beforeEach(() => {
    load("vercel");
    S().resetDemo();
    useDayStore.setState({ phase: null, chore: null, queue: [], approved: [], delivered: 0, alone: [], offer: null, answered: new Set() });
    useTrustStore.setState({ yes: {}, declinedAt: {}, handles: [] });
  });
  afterAll(() => {
    off();
    useLearningStore.setState({ log: NO_LEARNING, kept: "visit" });
    S().loadProfile(DEFAULT_PROFILE, null, { persist: false, announce: false });
  });

  it("remembers each answer, finds it again next visit, and keeps no names or words", () => {
    const m = attach();
    startDay();
    const first = useDayStore.getState().chore!;
    answerChore(true, { ...first.draft, edited: `Hey ${first.contact.first},\n\nA secret sentence.` });
    answerChore(false);
    expect(log().suggestions.map((s) => s.answer)).toEqual(["yes", "no"]);
    expect(log().suggestions[0]).toMatchObject({ kind: first.kind, account: first.accountId, person: first.contact.id, edit: { greeting: "Hey" } });
    const saved = [...m.data.values()].join();
    expect(saved).not.toContain("secret");
    expect(saved).not.toContain(first.contact.name);
    endDay();
    recordOutcome([log().suggestions[0].id], "reply");
    attach(false, m);
    expect(log().suggestions).toHaveLength(2);
    expect(log().suggestions[0].outcome).toBe("reply");
  });

  it("keeps each territory's results apart, a preview's to itself, and an unreadable log as it was", () => {
    const m = attach();
    startDay();
    answerChore(false);
    endDay();
    load("stripe");
    expect(log()).toEqual(NO_LEARNING);
    load("vercel");
    expect(log().suggestions).toHaveLength(1);
    const [key] = [...m.data.keys()];
    m.data.set(key, "{broken");
    attach(false, m);
    expect(useLearningStore.getState()).toMatchObject({ log: NO_LEARNING, kept: "visit" });
    startDay();
    answerChore(false);
    expect(m.data.get(key)).toBe("{broken");
    const p = attach(true);
    useDayStore.setState({ answered: new Set() });
    startDay();
    answerChore(false);
    expect(log().suggestions).toHaveLength(1);
    expect(p.data.size).toBe(0);
  });

  it("adds to what another tab saved instead of writing over it", () => {
    const m = attach();
    const [key, value] = (() => {
      recordOutcome([], "none");
      return [...m.data.entries()][0];
    })();
    m.data.set(key, JSON.stringify({ ...JSON.parse(value), suggestions: [letter({ id: "other-tab" })] }));
    startDay();
    answerChore(false);
    expect(log().suggestions.map((s) => s.id)[0]).toBe("other-tab");
    expect(log().suggestions).toHaveLength(2);
  });

  it("changes tomorrow's letters on a yes, and puts them back when it is taken back", () => {
    attach();
    useLearningStore.setState({ log: NO_LEARNING });
    const before = waiting();
    const p = { key: "greeting:Hey", lever: "habit" as const, title: "Open with “Hey”", why: "", patch: { greeting: "Hey" }, expected: 0 };
    answerProposal(p, false);
    expect(waiting()).toEqual(before);
    answerProposal(p, true);
    expect(waiting()[0].draft.greeting).toBe("Hey");
    takeBack(log().changes[0].id);
    expect(waiting()).toEqual(before);
    forgetEverything();
    expect(log()).toEqual(NO_LEARNING);
  });

  it("learns nothing from the film", () => {
    attach();
    startDay();
    useTerritoryStore.setState((s) => ({ demo: { ...s.demo, active: true } }));
    answerChore(false);
    expect(log().suggestions).toHaveLength(0);
    useTerritoryStore.setState((s) => ({ demo: { ...s.demo, active: false } }));
  });

  it("offers the review on a Friday, once, and only when there is something to say", () => {
    const friday = new Date(2026, 9, 9, 10).getTime();
    const sent = withLog([letter({ at: friday - 2 * DAY })]);
    expect(reviewDue(NO_LEARNING, friday)).toBe(false);
    expect(reviewDue(sent, friday)).toBe(true);
    expect(reviewDue({ ...sent, reviewed: friday - 3600_000 }, friday)).toBe(false);
    expect(reviewDue(sent, friday - DAY)).toBe(false);
    expect(reviewDue(sent, friday + 5 * DAY)).toBe(true);
  });

  it("writes notes a developer can act on without a single name in them", () => {
    const l = settled(withLog(lopsided(150)), []);
    const text = notes(l);
    expect(text).toContain("150 letters");
    expect(text).toMatch(/replace “(one small test|one team, two weeks)”/);
    expect(notes(NO_LEARNING)).toContain("Nothing yet");
    expect(settledLog().suggestions).toEqual(log().suggestions);
  });
});
