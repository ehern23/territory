import { z } from "zod";
import { DEFAULT_RULES, GREETINGS, MIX_KINDS, MOST_OF, OPENINGS, SIGNOFFS, WAITS, withPatch, type MixKind, type Patch, type Rules } from "./rules";
import type { JournalEntry } from "./history";
import { letterText, type Draft } from "./letter";

/**
 * How Territory learns, in two loops.
 *
 * 1. It remembers what it suggested, what the seller answered and what came of
 *    it, and proposes one change to its rules at a time. A pattern found in the
 *    older results has to hold in the newest ones too. The seller says yes or no.
 * 2. Each change it was allowed is then checked against what happened next. A
 *    change that didn't help is offered back, and every miss makes it ask for
 *    stronger evidence, promise less, and lean on the kinds of change that work.
 *
 * All of it is worked out from the log each time, so undoing something undoes
 * what was learned from it. Pure, and nothing here can change a rule by itself.
 */

export const LEARNING_LIMIT = 1000;
const DAY = 86_400_000;

const ref = z.string().min(1).max(256);
const at = z.int().positive().max(8640000000000000);
const suggestion = z.object({
  id: ref,
  at,
  kind: z.enum(["follow-up", "meeting", "hello", "news"]),
  account: ref,
  person: ref,
  /** Days since the last word, when it was suggested. */
  days: z.number().min(0).max(36500),
  opening: z.int().min(0).max(OPENINGS.length - 1).optional(),
  answer: z.enum(["yes", "no"]),
  /** Sent under standing permission, so it says nothing about what the seller likes. */
  alone: z.literal(true).optional(),
  /** What the seller's edit did. The words themselves are never kept. */
  edit: z
    .object({
      /** The share of the letter taken out (below zero: added). */
      cut: z.number().min(-20).max(1),
      greeting: z.enum(GREETINGS).optional(),
      signoff: z.enum(SIGNOFFS).optional(),
    })
    .optional(),
  /** What the seller said came of it. */
  outcome: z.enum(["reply", "meeting", "none"]).optional(),
});
const most = z.object({ "follow-up": z.int().min(0).max(4), meeting: z.int().min(0).max(2), hello: z.int().min(0).max(2) }).partial();
const patch = z
  .object({
    opening: z.int().min(0).max(OPENINGS.length - 1).nullable(),
    followUpAfter: z.union(WAITS.map((d) => z.literal(d))),
    most,
    short: z.boolean(),
    greeting: z.enum(GREETINGS),
    signoff: z.enum(["", ...SIGNOFFS]),
  })
  .partial();
const change = z.object({
  id: ref,
  at,
  lever: z.enum(["opening", "timing", "mix", "habit"]),
  key: ref,
  title: z.string().min(1).max(200),
  patch,
  /** How many more letters in a hundred were expected to be answered. */
  expected: z.number().min(-100).max(100),
  undone: at.optional(),
});
export const learningSchema = z.object({
  version: z.literal(1),
  suggestions: z.array(suggestion).max(LEARNING_LIMIT),
  changes: z.array(change).max(200),
  /** Changes the seller said no to. */
  declined: z.array(z.object({ key: ref, at })).max(200),
  /** When the seller last looked at the review. */
  reviewed: at.optional(),
});
export type Suggestion = z.infer<typeof suggestion>;
export type Outcome = NonNullable<Suggestion["outcome"]>;
export type Change = z.infer<typeof change>;
export type Lever = Change["lever"];
export type Learning = z.infer<typeof learningSchema>;
export const NO_LEARNING: Learning = { version: 1, suggestions: [], changes: [], declined: [] };

/** The rules in force: the ones it came with, and every change still standing, in order. */
export function rulesOf(log: Pick<Learning, "changes">): Rules {
  return log.changes.reduce<Rules>((r, c) => (c.undone ? r : withPatch(r, c.patch as Patch)), DEFAULT_RULES);
}

/* ------------------------------------------------------------------------ */
/* What happened                                                             */
/* ------------------------------------------------------------------------ */

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** What an edit did to a letter, without keeping any of it. */
export function readEdit(draft: Draft, first: string, from: string): Suggestion["edit"] {
  if (!draft.edited) return undefined;
  const { edited, ...plain } = draft;
  const before = words(letterText(plain, first, from));
  const lines = edited.split("\n").map((l) => l.trim()).filter(Boolean);
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const opener = lines[0]?.replace(/[,!.:]+$/, "") ?? "";
  const closers = lines.slice(-2).map((l) => l.replace(/[,!.]+$/, ""));
  const greeting = GREETINGS.find((g) => same(opener, `${g} ${first}`) || same(opener, g));
  const signoff = SIGNOFFS.find((s) => closers.some((l) => same(l, s)));
  return { cut: Math.max(-20, Math.min(1, before ? 1 - words(edited) / before : 0)), ...(greeting && { greeting }), ...(signoff && { signoff }) };
}

/**
 * What came of a letter. The seller's own word first; otherwise a reply or a
 * meeting with that person recorded in the two weeks after it. Silence is not
 * "no reply" until the seller says so.
 */
export function outcomeOf(s: Suggestion, journal: readonly JournalEntry[] = []): Outcome | undefined {
  if (s.answer !== "yes") return undefined;
  if (s.outcome) return s.outcome;
  let found: Outcome | undefined;
  for (const { at, action: a } of journal) {
    if (a.type !== "status" || a.person !== s.person || at <= s.at || at - s.at > 14 * DAY) continue;
    if (a.status === "meeting") return "meeting";
    if (a.status === "engaged") found = "reply";
  }
  return found;
}

/** Fill in what the journal knows, so everything below can read `outcome`. */
export function settled(log: Learning, journal: readonly JournalEntry[]): Learning {
  return { ...log, suggestions: log.suggestions.map((s) => (s.outcome || s.answer === "no" ? s : { ...s, outcome: outcomeOf(s, journal) })) };
}

/** Letters old enough to have been answered, that nobody has said anything about. Newest first. */
export function unheard(log: Learning, now: number): Suggestion[] {
  return log.suggestions.filter((s) => s.answer === "yes" && !s.outcome && now - s.at >= DAY && now - s.at < 60 * DAY).sort((a, b) => b.at - a.at);
}

/* ------------------------------------------------------------------------ */
/* Comparing                                                                 */
/* ------------------------------------------------------------------------ */

export interface Tally {
  n: number;
  worked: number;
}
export const rateOf = (t: Tally) => (t.n ? t.worked / t.n : 0);
type Heard = Suggestion & { outcome: Outcome };
const isHeard = (s: Suggestion): s is Heard => s.answer === "yes" && !!s.outcome;
const tally = (rows: readonly Heard[]): Tally => ({ n: rows.length, worked: rows.filter((s) => s.outcome !== "none").length });

/** How sure the numbers are that `a` really does better than `b`, 0 to 1. Small samples are pulled toward a coin toss. */
export function confidence(a: Tally, b: Tally): number {
  const p = (t: Tally) => (t.worked + 1) / (t.n + 2);
  const v = (t: Tally) => (p(t) * (1 - p(t))) / (t.n + 2);
  const z = (p(a) - p(b)) / Math.sqrt(v(a) + v(b));
  // Normal distribution function (Abramowitz & Stegun 26.2.17).
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - tail : tail;
}

/** Results before anything is said about a pattern: in each group, and in each group of the newest third. */
export const ENOUGH = 15;
const ENOUGH_NEW = 4;

interface Split {
  a: Tally;
  b: Tally;
  /** The same comparison in the newest third, which the pattern was not found in. */
  newA: Tally;
  newB: Tally;
  sure: number;
  /** Points per hundred, pulled in for a small sample. */
  lift: number;
}

function split(rows: readonly Heard[], inA: (s: Heard) => boolean): Split {
  const from = Math.floor((rows.length * 2) / 3);
  const [older, newer] = [rows.slice(0, from), rows.slice(from)];
  const part = (set: readonly Heard[]) => [tally(set.filter(inA)), tally(set.filter((s) => !inA(s)))] as const;
  const [a, b] = part(rows);
  const [oldA, oldB] = part(older);
  const [newA, newB] = part(newer);
  const shrink = Math.min(a.n, b.n) / (Math.min(a.n, b.n) + 20);
  return { a, b, newA, newB, sure: confidence(oldA, oldB), lift: 100 * (rateOf(a) - rateOf(b)) * shrink };
}

/** Found in the older results, and still there in the newest. */
const holds = (s: Split, bar: number) =>
  Math.min(s.a.n, s.b.n) >= ENOUGH && Math.min(s.newA.n, s.newB.n) >= ENOUGH_NEW && s.sure >= bar && rateOf(s.newA) > rateOf(s.newB);

/* ------------------------------------------------------------------------ */
/* Loop two: how well its own changes have gone                              */
/* ------------------------------------------------------------------------ */

export type Verdict = "helped" | "didnt" | "watching";
export interface Judged {
  verdict: Verdict;
  /** Results since, out of those needed for a first verdict. */
  results: number;
  needed: number;
  /** Points per hundred seen since. */
  seen: number;
}

/** Results after a change before it is judged, and when a verdict is due either way. */
const FIRST_LOOK = 30;
const LAST_LOOK = 120;
const HABIT_LOOK = 8;

const byHand = (s: Suggestion) => s.answer === "yes" && !s.alone;

/** What happened after a change, against what it was up against. */
export function judge(c: Change, log: Learning): Judged {
  const until = c.undone ?? Infinity;
  const after = log.suggestions.filter((s) => s.at > c.at && s.at <= until);
  if (c.lever === "habit") {
    // A habit was picked up right if the seller stopped having to make the same change.
    const letters = after.filter(byHand);
    const fixed = letters.filter((s) => s.edit && fights(c.patch as Patch, s.edit)).length;
    const verdict = letters.length < HABIT_LOOK ? "watching" : fixed / letters.length > 0.4 ? "didnt" : "helped";
    return { verdict, results: letters.length, needed: HABIT_LOOK, seen: 0 };
  }
  const heard = after.filter(isHeard);
  let a: Tally;
  let b: Tally;
  if (c.lever === "timing") {
    const follow = (rows: readonly Heard[]) => rows.filter((s) => s.kind === "follow-up");
    a = tally(follow(heard));
    b = tally(follow(log.suggestions.filter((s) => s.at <= c.at && c.at - s.at < 120 * DAY).filter(isHeard)));
  } else {
    const side = sideOf(c.patch as Patch);
    const rows = c.lever === "opening" ? heard.filter((s) => s.opening !== undefined) : heard.filter((s) => s.kind !== "news");
    a = tally(rows.filter((s) => side(s)));
    b = tally(rows.filter((s) => !side(s)));
    // "Fewer of these" was right if they are still the ones that go unanswered.
    if (c.key.endsWith(":fewer")) [a, b] = [b, a];
  }
  const results = c.lever === "timing" ? a.n : a.n + b.n;
  const sure = confidence(a, b);
  const seen = Math.round(1000 * (rateOf(a) - rateOf(b))) / 10;
  const early = results >= FIRST_LOOK && Math.min(a.n, b.n) >= 6;
  const verdict: Verdict = results >= LAST_LOOK ? (sure >= 0.6 ? "helped" : "didnt") : !early ? "watching" : sure >= 0.95 ? "helped" : sure <= 0.1 ? "didnt" : "watching";
  return { verdict, results, needed: FIRST_LOOK, seen };
}

function sideOf(p: Patch): (s: Heard) => boolean {
  if (p.opening !== undefined) return (s) => s.opening === p.opening;
  const kind = Object.keys(p.most ?? {})[0];
  return (s) => s.kind === kind;
}

/** The seller is still putting back what a habit change took out, or the other way round. */
function fights(p: Patch, e: NonNullable<Suggestion["edit"]>): boolean {
  if (p.short !== undefined) return p.short ? e.cut <= -0.2 : e.cut >= 0.2;
  if (p.greeting) return !!e.greeting && e.greeting !== p.greeting;
  return p.signoff !== undefined && !!e.signoff && e.signoff !== p.signoff;
}

export interface Learner {
  /** How sure it has to be before it suggests anything resting on results. Never less than FLOOR. */
  bar: number;
  /** How much of a promised gain it has learned to believe, 0.25 to 1. */
  belief: number;
  /** Which kinds of change have been worth trying, 0 to 1. */
  worth: Record<Lever, number>;
  helped: number;
  didnt: number;
}
/**
 * Where the bar starts, and how far its own record can move it. A dozen
 * patterns are looked at every time, so the start is strict: in practice runs
 * where nothing matters, it stays quiet for a year about five times in six.
 */
export const START = 0.995;
export const FLOOR = 0.95;
export const CEILING = 0.9995;

/** Everything it has learned about its own learning, from how its changes turned out. */
export function learner(log: Learning): Learner {
  const count = { helped: 0, didnt: 0 };
  const by: Record<Lever, [helped: number, judged: number]> = { opening: [0, 0], timing: [0, 0], mix: [0, 0], habit: [0, 0] };
  let promised = 0;
  let seen = 0;
  for (const c of log.changes) {
    const j = judge(c, log);
    if (j.verdict === "watching") continue;
    by[c.lever][1]++;
    if (j.verdict === "helped") by[c.lever][0]++;
    if (c.lever === "habit") continue;
    count[j.verdict]++;
    promised += Math.max(0, c.expected);
    seen += Math.max(0, j.seen);
  }
  // A change that helped makes the next one easier to suggest. One that didn't makes it harder.
  const doubt = (1 - START) * 2.5 ** count.helped * 0.4 ** count.didnt;
  const worth = Object.fromEntries(Object.entries(by).map(([k, [h, n]]) => [k, (h + 1) / (n + 1)])) as Record<Lever, number>;
  return { bar: 1 - Math.max(1 - CEILING, Math.min(1 - FLOOR, doubt)), belief: Math.max(0.25, Math.min(1, (seen + 10) / (promised + 10))), worth, ...count };
}

/* ------------------------------------------------------------------------ */
/* Loop one: the next change                                                 */
/* ------------------------------------------------------------------------ */

export interface Proposal {
  key: string;
  lever: Lever;
  title: string;
  why: string;
  patch: Patch;
  expected: number;
  /** The two groups compared, when it rests on results. */
  evidence?: { a: Tally & { label: string }; b: Tally & { label: string }; newA: Tally; newB: Tally };
  /** The change this would take back. */
  undoes?: string;
}

const KIND: Record<MixKind, { many: string; one: string }> = {
  "follow-up": { many: "follow-ups", one: "follow-up" },
  meeting: { many: "meeting requests", one: "meeting request" },
  hello: { many: "introductions", one: "introduction" },
};
const DECLINED_FOR = 60 * DAY;
/** The last letters the seller answered by hand, and how many have to agree before it is a habit. */
const RECENT = 8;
const AGREE = 5;

/** The one change worth making now, or null. `self` is how careful it has learned to be. */
export function propose(log: Learning, now: number, self: Learner = learner(log)): Proposal | null {
  const rules = rulesOf(log);
  const open = (key: string) => !log.declined.some((d) => d.key === key && now - d.at < DECLINED_FOR);

  // A change that didn't help goes first: put it back before trying anything else.
  const standing = log.changes.filter((c) => !c.undone);
  const judged = standing.map((c) => ({ c, j: judge(c, log) }));
  for (const { c, j } of judged) {
    if (j.verdict !== "didnt" || !open(`undo:${c.id}`)) continue;
    const why =
      c.lever === "habit"
        ? `In the ${j.results} letters since, you have often changed it back.`
        : `I expected about ${Math.round(c.expected)} more replies in every 100 letters. After ${j.results} results it is ${j.seen > 0 ? `only ${Math.round(j.seen)} more` : j.seen < 0 ? `${Math.round(-j.seen)} fewer` : "no different"}.`;
    return { key: `undo:${c.id}`, lever: c.lever, title: `Take back: ${c.title}`, why, patch: {}, expected: 0, undoes: c.id };
  }

  const habit = habitChange(log, rules).find((p) => open(p.key));
  if (habit) return habit;

  // One at a time, or there is no telling which of them made the difference.
  if (judged.some(({ c, j }) => c.lever !== "habit" && j.verdict === "watching")) return null;

  const undone = new Set(log.changes.filter((c) => c.undone && now - c.undone < 2 * DECLINED_FOR).map((c) => c.key));
  const found = resultChanges(log, rules, self)
    .filter((p) => open(p.key) && !undone.has(p.key))
    .sort((a, b) => b.expected * self.worth[b.lever] - a.expected * self.worth[a.lever]);
  return found[0] ?? null;
}

/** What the seller keeps doing by hand. These rest on their own choices, not on results. */
function habitChange(log: Learning, rules: Rules): Proposal[] {
  const out: Proposal[] = [];
  const last = log.changes.filter((c) => c.lever === "habit").reduce((t, c) => Math.max(t, c.at, c.undone ?? 0), 0);
  const recent = log.suggestions.filter((s) => byHand(s) && s.at > last).slice(-RECENT);
  const agree = (test: (e: NonNullable<Suggestion["edit"]>) => boolean) => recent.filter((s) => s.edit && test(s.edit)).length;
  const add = (key: string, title: string, why: string, patch: Patch) => out.push({ key, lever: "habit", title, why, patch, expected: 0 });

  const cut = agree((e) => e.cut >= 0.2);
  if (!rules.short && cut >= AGREE) add("short:on", "Write shorter letters", `You cut ${cut} of your last ${recent.length} letters by a fifth or more.`, { short: true });
  const grown = agree((e) => e.cut <= -0.2);
  if (rules.short && grown >= AGREE) add("short:off", "Write fuller letters", `You added to ${grown} of your last ${recent.length} letters.`, { short: false });
  for (const g of GREETINGS) {
    const n = g === rules.greeting ? 0 : agree((e) => e.greeting === g);
    if (n >= AGREE) add(`greeting:${g}`, `Open with “${g}”`, `You changed “${rules.greeting}” to “${g}” in ${n} of your last ${recent.length} letters.`, { greeting: g });
  }
  for (const s of SIGNOFFS) {
    const n = s === rules.signoff ? 0 : agree((e) => e.signoff === s);
    if (n >= AGREE) add(`signoff:${s}`, `Sign off with “${s}”`, `You added “${s}” to ${n} of your last ${recent.length} letters.`, { signoff: s });
  }

  // Turned down again and again: suggest it less, but never stop.
  const answered = log.suggestions.filter((s) => !s.alone && s.at > last);
  for (const kind of MIX_KINDS) {
    const rows = answered.filter((s) => s.kind === kind).slice(-10);
    const no = rows.filter((s) => s.answer === "no").length;
    const now = rules.most[kind];
    if (rows.length === 10 && no >= 8 && now > 0) add(`skip:${kind}`, `Suggest fewer ${KIND[kind].many}`, `You said not today to ${no} of the last 10.`, { most: { [kind]: now - 1 } });
  }
  return out;
}

/** What gets answered. Each has to clear the bar on older results and hold in the newest. */
function resultChanges(log: Learning, rules: Rules, self: Learner): Proposal[] {
  const out: Proposal[] = [];
  const heard = log.suggestions.filter(isHeard);
  const add = (key: string, lever: Lever, title: string, patch: Patch, s: Split, a: string, b: string) => {
    if (!holds(s, self.bar)) return;
    const pct = (t: Tally) => `${Math.round(100 * rateOf(t))} times in 100`;
    out.push({
      key,
      lever,
      title,
      why: `${a[0].toUpperCase()}${a.slice(1)} were answered ${pct(s.a)}. ${b[0].toUpperCase()}${b.slice(1)}: ${pct(s.b)}.`,
      patch,
      expected: Math.round(s.lift * self.belief * 10) / 10,
      evidence: { a: { ...s.a, label: a }, b: { ...s.b, label: b }, newA: s.newA, newB: s.newB },
    });
  };

  const follow = heard.filter((s) => s.kind === "follow-up");
  const worded = follow.filter((s) => s.opening !== undefined);
  OPENINGS.forEach((name, i) => {
    if (rules.opening === i) return;
    add(`opening:${i}`, "opening", `Lean on follow-ups offering ${name}`, { opening: i }, split(worded, (s) => s.opening === i), `follow-ups offering ${name}`, "the other wordings");
  });

  const step = WAITS.findIndex((d) => d === rules.followUpAfter);
  const line = rules.followUpAfter + 7;
  const early = split(follow, (s) => s.days < line);
  const late = split(follow, (s) => s.days >= line);
  if (step > 0) add(`timing:${WAITS[step - 1]}`, "timing", `Follow up after ${WAITS[step - 1]} days, not ${WAITS[step]}`, { followUpAfter: WAITS[step - 1] }, early, `follow-ups within ${line} days`, "later ones");
  if (step < WAITS.length - 1) add(`timing:${WAITS[step + 1]}`, "timing", `Wait ${WAITS[step + 1]} days to follow up, not ${WAITS[step]}`, { followUpAfter: WAITS[step + 1] }, late, `follow-ups after ${line} days or more`, "sooner ones");

  const mixed = heard.filter((s) => s.kind !== "news");
  for (const kind of MIX_KINDS) {
    const now = rules.most[kind];
    const { many } = KIND[kind];
    if (now < MOST_OF[kind]) add(`mix:${kind}:more`, "mix", `Suggest more ${many}`, { most: { [kind]: now + 1 } }, split(mixed, (s) => s.kind === kind), many, "other letters");
    if (now > 0) add(`mix:${kind}:fewer`, "mix", `Suggest fewer ${many}`, { most: { [kind]: now - 1 } }, split(mixed, (s) => s.kind !== kind), "other letters", many);
  }
  return out;
}

/* ------------------------------------------------------------------------ */
/* The seller's answer                                                       */
/* ------------------------------------------------------------------------ */

export function accept(log: Learning, p: Proposal, now: number): Learning {
  if (p.undoes) return { ...log, changes: log.changes.map((c) => (c.id === p.undoes ? { ...c, undone: now } : c)) };
  const next: Change = { id: `${p.key}@${now}`, at: now, lever: p.lever, key: p.key, title: p.title, patch: p.patch as Change["patch"], expected: p.expected };
  return { ...log, changes: [...log.changes, next].slice(-200) };
}

export function decline(log: Learning, p: Proposal, now: number): Learning {
  return { ...log, declined: [...log.declined.filter((d) => d.key !== p.key), { key: p.key, at: now }].slice(-200) };
}

/* ------------------------------------------------------------------------ */
/* For the code itself                                                       */
/* ------------------------------------------------------------------------ */

export interface Row extends Tally {
  label: string;
}

/** What got answered so far, by kind and by follow-up wording. */
export function results(log: Learning): { kinds: Row[]; openings: Row[]; heard: number } {
  const heard = log.suggestions.filter(isHeard);
  const name = (s: string) => s[0].toUpperCase() + s.slice(1);
  const row = (label: string, rows: readonly Heard[]): Row => ({ label: name(label), ...tally(rows) });
  return {
    heard: heard.length,
    kinds: [...MIX_KINDS.map((k) => row(KIND[k].many, heard.filter((s) => s.kind === k))), row("notes about news", heard.filter((s) => s.kind === "news"))],
    openings: OPENINGS.map((o, i) => row(o, heard.filter((s) => s.kind === "follow-up" && s.opening === i))),
  };
}

/**
 * Some changes need new code: a wording nobody has written yet, a rule that
 * doesn't exist. This is the evidence for a person (or their coding agent) to
 * start from. Counts only: no accounts, people or words from a letter.
 */
export function notes(log: Learning): string {
  const { kinds, openings, heard } = results(log);
  const self = learner(log);
  const line = (r: Row) => `- ${r.label}: ${r.worked} of ${r.n} answered`;
  const tried = openings.filter((o) => o.n >= ENOUGH);
  const worst = tried.length === OPENINGS.length ? [...tried].sort((a, b) => rateOf(a) - rateOf(b))[0] : null;
  const said = (c: Change) => (c.undone ? "taken back" : { helped: "helped", didnt: "didn't help", watching: "still being checked" }[judge(c, log).verdict]);
  return [
    "# What Territory has learned",
    "",
    `${heard} letters with a known result. Counts only; no accounts, people or letter text.`,
    "",
    "## By kind",
    ...kinds.map(line),
    "",
    "## By follow-up wording",
    ...openings.map(line),
    "",
    "## Changes made",
    ...(log.changes.length ? log.changes.map((c) => `- ${c.title}: ${said(c)}`) : ["- None yet"]),
    "",
    `Evidence it asks for before suggesting a change: ${(self.bar * 100).toFixed(1)}% sure.`,
    "",
    "## Worth doing in the code",
    worst
      ? `- Write a new wording to replace “${worst.label.toLowerCase()}”, the least answered. The wordings are PICK_UP in src/domain/letter.ts and OPENINGS in src/domain/rules.ts. Old results for that position no longer apply, so clear them.`
      : `- Nothing yet: each wording needs ${ENOUGH} known results first.`,
    "- Run `npm test` and `npm run evaluate` before proposing it, and open a pull request for the owner to approve.",
  ].join("\n");
}
