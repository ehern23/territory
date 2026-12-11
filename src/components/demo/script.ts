import { useTerritoryStore } from "@/store/useTerritoryStore";
import type { AccountView, TerritorySummary } from "@/store/selectors";
import type { Prospect } from "@/domain/types";
import { STAGE_BY_MATURITY, formatMoney } from "@/domain/commercial";
import { HEALTH_HEX, HEALTH_LABEL } from "@/domain/health";

/**
 * The demo film: eleven scenes, about eighty seconds, no presenter needed.
 *
 * It teaches the forest's vocabulary one idea at a time on a single tree
 * (an account is a tree, height is potential, branches are business units,
 * the canopy is health, fruit is pipeline), shows the forest answering what
 * happens in the business (silence, a meeting, a wider deal, a signal), then
 * pulls back and hands the territory over.
 *
 * Each scene is data: what the camera does, what the caption says, and at
 * most one timed `cue` that changes the territory while the viewer watches.
 * Jumping to any scene replays the story from a clean territory, so the film
 * reads the same however it is scrubbed. The viewer's own data is set aside
 * when the film starts and put back when it ends (see the store).
 *
 * The story follows whichever seller is active: the flagship account is the
 * territory's first account, the live limb is its first business unit with an
 * opportunity, and the expansion is its forming (latent) opportunity.
 */

/** Who and what the film focuses on, derived from the active territory. */
export interface DemoPlan {
  focusId: string;
  focusName: string;
  /** Business unit carrying the live evaluation. */
  branchUnitId: string | null;
  branchUnitName: string;
  /** A deliberately dormant business unit, if the account has one. */
  dormantUnitId: string | null;
  dormantUnitName: string | null;
  /** The opportunity an executive meeting should bring to life. */
  expansionOppId: string | null;
  expansionUnitName: string;
  unitCount: number;
}

/** The five ideas the film teaches, in the order it teaches them. */
export type KeyId = "tree" | "height" | "branches" | "canopy" | "fruit";
export const MOVIE_KEY: { id: KeyId; sign: string; means: string }[] = [
  { id: "tree", sign: "Tree", means: "an account" },
  { id: "height", sign: "Height", means: "its potential" },
  { id: "branches", sign: "Branches", means: "business units" },
  { id: "canopy", sign: "Canopy", means: "relationship health" },
  { id: "fruit", sign: "Fruit", means: "pipeline" },
];

/**
 * Where the camera is in a scene, described by its subject rather than by
 * coordinates; `three/movieShots.ts` turns it into a pose for the real forest.
 * `turn` swings the view round its subject (radians), `close` scales the
 * distance (below 1 is nearer).
 */
export type MovieFrame =
  /** `into: "dawn"` looks toward the sunrise, so the giants are lit from behind. */
  | { on: "territory"; turn?: number; close?: number; into?: "dawn" }
  | { on: "lake"; turn?: number; close?: number }
  | { on: "tree"; accountId: string; part: "whole" | "rise" | "crown"; turn?: number; close?: number; into?: "dawn" }
  | { on: "limb"; accountId: string; unitId: string | null; turn?: number; close?: number }
  | { on: "fruit"; accountId: string; opportunityId: string | null; close?: number };

/** One continuous move: the camera travels from `from` to `to` over the scene. */
export interface MovieShot {
  from: MovieFrame;
  to: MovieFrame;
}

export interface MovieContext {
  summary: TerritorySummary;
  /** The flagship account, live. */
  focus: AccountView | undefined;
  /** The account with the least potential, for contrast with the flagship. */
  smallest: AccountView | undefined;
  plan: DemoPlan;
  /** The stakeholder most recently met at the flagship, if any. */
  lastMeeting: Prospect | null;
  /** The newest signal on the flagship's dormant unit, once one has arrived. */
  signalTitle: string | null;
  /** Touch screens are tapped, not clicked. */
  touch: boolean;
}

export interface MovieCaption {
  line: string;
  sub: string;
}

/** A live number shown beside the caption; it counts when the territory changes. */
export interface MovieStat {
  label: string;
  value: number;
  format: "number" | "money" | "days";
  /** Colour of the figure, when it means something (health). */
  tone?: string;
}

export interface MovieScene {
  id: string;
  /** How long the scene runs. The last scene holds until the viewer acts. */
  seconds: number;
  /** Small label above the caption. */
  kicker: string;
  /** Name the business units at the limb tips (wide screens only). */
  limbLabels?: boolean;
  /** The idea this scene adds to the key, if any. */
  teaches?: KeyId;
  caption: (c: MovieContext) => MovieCaption;
  /** The caption once the cue has fired. */
  after?: (c: MovieContext) => MovieCaption;
  stats?: (c: MovieContext) => MovieStat[];
  shot: (plan: DemoPlan) => MovieShot;
  /** Set the stage: runs the moment the scene starts. */
  enter: (plan: DemoPlan) => void;
  /** The moment the forest changes, `at` seconds into the scene. */
  cue?: { at: number; run: (plan: DemoPlan) => void };
}

const S = () => useTerritoryStore.getState();

const EMPTY_PLAN: DemoPlan = {
  focusId: "",
  focusName: "",
  branchUnitId: null,
  branchUnitName: "",
  dormantUnitId: null,
  dormantUnitName: null,
  expansionOppId: null,
  expansionUnitName: "",
  unitCount: 0,
};

export function demoPlan(s: Pick<ReturnType<typeof S>, "accounts"> = S()): DemoPlan {
  const account = s.accounts[0];
  if (!account) return EMPTY_PLAN;
  const branch = account.businessUnits.find((bu) => account.opportunities.some((o) => o.businessUnitId === bu.id)) ?? account.businessUnits[0];
  const dormant = account.businessUnits.find((bu) => bu.status === "dormant");
  const expansion = account.opportunities.find((o) => o.latent) ?? account.opportunities[1] ?? account.opportunities[0];
  const expansionUnit = expansion ? account.businessUnits.find((bu) => bu.id === expansion.businessUnitId) : undefined;
  return {
    focusId: account.id,
    focusName: account.name,
    branchUnitId: branch?.id ?? null,
    branchUnitName: branch?.name ?? "",
    dormantUnitId: dormant?.id ?? null,
    dormantUnitName: dormant?.name ?? null,
    expansionOppId: expansion?.id ?? null,
    expansionUnitName: expansionUnit?.name ?? branch?.name ?? "",
    unitCount: account.businessUnits.length,
  };
}

/** "VP, Engineer's Platform & Experience" → "VP of Engineer's Platform & Experience". */
export function spokenTitle(title: string): string {
  return title.replace(", ", " of ");
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
function countWord(n: number, capital = false) {
  const w = NUMBER_WORDS[n] ?? String(n);
  return capital ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}
const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

/** The expansion opportunity's live state on the flagship. */
function expansion(c: MovieContext) {
  const opp = c.focus?.opportunities.find((o) => o.opportunity.id === c.plan.expansionOppId);
  const value = c.plan.expansionOppId ? (c.focus?.commercial.dealValues[c.plan.expansionOppId] ?? 0) : 0;
  return { stage: opp?.maturity ? STAGE_BY_MATURITY[opp.maturity] : null, value };
}

const health = (c: MovieContext): MovieStat[] =>
  c.focus ? [{ label: "Health", value: c.focus.health.score, format: "number", tone: HEALTH_HEX[c.focus.health.band] }] : [];

/** How long the account is left alone in the film. */
export const QUIET_DAYS = 75;

export const MOVIE_SCENES: MovieScene[] = [
  {
    id: "territory",
    seconds: 6.5,
    kicker: "A sales territory",
    caption: ({ summary }) => ({
      line: "This forest is a sales territory.",
      sub: `${countWord(summary.accounts, true)} ${plural(summary.accounts, "account")} and ${formatMoney(summary.potential)} a year of potential, grown instead of listed. Here is how to read it.`,
    }),
    shot: () => ({ from: { on: "territory", turn: -0.22, close: 0.86 }, to: { on: "territory", turn: -0.06 } }),
    enter: () => {
      S().returnToForest();
      useTerritoryStore.setState({ filter: "all" });
    },
  },
  {
    id: "tree",
    seconds: 6.5,
    kicker: "Tree",
    teaches: "tree",
    caption: ({ plan }) => ({
      line: "Every tree is an account.",
      sub: `This one is ${plan.focusName}. Everything about the tree comes from what is happening in the account.`,
    }),
    shot: (p) => ({
      from: { on: "tree", accountId: p.focusId, part: "whole", turn: -0.3, close: 1.12 },
      to: { on: "tree", accountId: p.focusId, part: "whole", turn: 0.05 },
    }),
    enter: (p) => S().enterAccount(p.focusId),
  },
  {
    id: "height",
    seconds: 7.5,
    kicker: "Height",
    teaches: "height",
    caption: ({ focus, smallest, plan }) => {
      const tall = focus ? formatMoney(focus.commercial.potentialArr) : "";
      const contrast =
        smallest && smallest.account.id !== plan.focusId
          ? ` ${smallest.account.name}, at ${formatMoney(smallest.commercial.potentialArr)}, is the shortest.`
          : "";
      return {
        line: "Height is how much the account could be worth.",
        sub: `${plan.focusName} could be worth ${tall} a year, so it is the tallest tree here.${contrast}`,
      };
    },
    stats: ({ focus }) => (focus ? [{ label: "Potential a year", value: focus.commercial.potentialArr, format: "money" }] : []),
    shot: (p) => ({
      from: { on: "tree", accountId: p.focusId, part: "rise", turn: 0.1, close: 0.8 },
      to: { on: "tree", accountId: p.focusId, part: "whole", turn: 0.42, close: 1.28 },
    }),
    enter: (p) => {
      if (S().activeAccountId !== p.focusId) S().enterAccount(p.focusId);
    },
  },
  {
    id: "branches",
    seconds: 8,
    kicker: "Branches",
    teaches: "branches",
    limbLabels: true,
    caption: ({ plan }) => ({
      line: "Each main branch is a part of the company.",
      sub: `${plan.focusName} has ${countWord(plan.unitCount)} business ${plural(plan.unitCount, "unit")}, so its tree has ${countWord(plan.unitCount)} main ${plural(plan.unitCount, "branch", "branches")}.`,
    }),
    after: ({ plan }) => ({
      line: `${plan.branchUnitName} is where the conversation is live.`,
      sub: plan.dormantUnitName
        ? `It is the fullest branch. ${plan.dormantUnitName} is bare: nobody is working it yet.`
        : "It is the fullest branch. Thinner branches are parts of the company nobody is working yet.",
    }),
    shot: (p) => ({
      from: { on: "tree", accountId: p.focusId, part: "crown", turn: 0.5, close: 1.15 },
      to: { on: "limb", accountId: p.focusId, unitId: p.branchUnitId, close: 1.25 },
    }),
    enter: (p) => {
      if (S().activeAccountId !== p.focusId) S().enterAccount(p.focusId);
      S().focusBusinessUnit(null);
    },
    cue: { at: 3.4, run: (p) => S().focusBusinessUnit(p.branchUnitId) },
  },
  {
    id: "canopy",
    seconds: 6,
    kicker: "Canopy",
    teaches: "canopy",
    caption: ({ focus }) => ({
      line: "The canopy is the health of the relationship.",
      sub: `Full and green means people are talking to you. Right now this account is ${focus ? HEALTH_LABEL[focus.health.band].toLowerCase() : "healthy"}.`,
    }),
    stats: health,
    shot: (p) => ({
      from: { on: "tree", accountId: p.focusId, part: "crown", turn: -0.35, close: 1.1 },
      to: { on: "tree", accountId: p.focusId, part: "crown", turn: -0.12, close: 0.95 },
    }),
    enter: () => S().focusBusinessUnit(null),
  },
  {
    id: "cold",
    seconds: 9,
    kicker: "Going cold",
    caption: () => ({
      line: "Now stop calling.",
      sub: `No emails and no meetings for ${QUIET_DAYS} days.`,
    }),
    after: ({ focus }) => ({
      line: "The account goes cold, and you can see it.",
      sub: `The leaves turn to autumn colours and thin out. Health is down to ${focus?.health.score ?? 0}, long before a forecast would say so.`,
    }),
    stats: (c) => [...(c.focus ? [{ label: "Days since a touch", value: c.focus.daysSince, format: "days" as const }] : []), ...health(c)],
    shot: (p) => ({
      from: { on: "tree", accountId: p.focusId, part: "crown", turn: -0.12, close: 0.95 },
      to: { on: "tree", accountId: p.focusId, part: "whole", turn: 0.3, close: 0.92 },
    }),
    enter: () => S().focusBusinessUnit(null),
    cue: { at: 2.4, run: (p) => S().simulateNeglect(p.focusId, QUIET_DAYS) },
  },
  {
    id: "meeting",
    seconds: 9,
    kicker: "One meeting",
    caption: () => ({
      line: "Then one conversation changes it.",
      sub: "A senior stakeholder agrees to meet.",
    }),
    after: (c) => {
      const who = c.lastMeeting ? `${c.lastMeeting.name}, ${spokenTitle(c.lastMeeting.title)}, takes the meeting.` : "The meeting happens.";
      const { value } = expansion(c);
      return {
        line: "The canopy fills back in.",
        sub: `${who} A new ${formatMoney(value)} deal buds on the ${c.plan.expansionUnitName} branch.`,
      };
    },
    stats: health,
    shot: (p) => ({
      from: { on: "tree", accountId: p.focusId, part: "whole", turn: 0.3, close: 0.92 },
      to: { on: "fruit", accountId: p.focusId, opportunityId: p.expansionOppId, close: 2.4 },
    }),
    enter: () => S().focusBusinessUnit(null),
    cue: { at: 2.6, run: (p) => S().runActivity(p.focusId, "exec-meeting") },
  },
  {
    id: "fruit",
    seconds: 9,
    kicker: "Fruit",
    teaches: "fruit",
    caption: () => ({
      line: "Fruit is pipeline.",
      sub: "Each fruit is a deal. A new one starts small and green.",
    }),
    after: (c) => {
      const { stage } = expansion(c);
      return {
        line: "As the deal matures, the fruit ripens.",
        sub: `Two more stakeholders join${stage ? `, the deal moves to ${stage},` : ""} and the fruit grows and warms in colour.`,
      };
    },
    stats: ({ focus }) => (focus ? [{ label: "Open pipeline", value: focus.pipeline.open, format: "money" }] : []),
    shot: (p) => ({
      from: { on: "fruit", accountId: p.focusId, opportunityId: p.expansionOppId, close: 1.6 },
      to: { on: "fruit", accountId: p.focusId, opportunityId: p.expansionOppId, close: 1 },
    }),
    enter: () => S().focusBusinessUnit(null),
    cue: { at: 3, run: (p) => S().runActivity(p.focusId, "multithread") },
  },
  {
    id: "signal",
    seconds: 8,
    kicker: "Signals",
    limbLabels: true,
    caption: ({ plan }) => ({
      line: "The forest listens to the outside world too.",
      sub: plan.dormantUnitName ? `${plan.dormantUnitName} has been bare all this time.` : "News about an account reaches its tree.",
    }),
    after: ({ plan, signalTitle }) => ({
      line: plan.dormantUnitName ? "A signal arrives, and the bare branch buds." : "A signal arrives, and the tree answers.",
      sub: signalTitle ? `${signalTitle.replace(/[.!?]+$/, "")}. A reason to start a conversation there.` : "A reason to start a conversation there.",
    }),
    shot: (p) => ({
      from: { on: "limb", accountId: p.focusId, unitId: p.dormantUnitId, close: 1.7, turn: -0.25 },
      to: { on: "limb", accountId: p.focusId, unitId: p.dormantUnitId, close: 1.1 },
    }),
    enter: (p) => S().focusBusinessUnit(p.dormantUnitId),
    cue: {
      at: 2.6,
      run: (p) => {
        if (p.dormantUnitId) S().simulateTrigger(p.dormantUnitId);
      },
    },
  },
  {
    id: "forest",
    seconds: 8.5,
    kicker: "The whole territory",
    caption: () => ({
      line: "Step back, and you can read all of it at once.",
      sub: "Tall trees are the big accounts. Green ones are healthy. Fruit is money in play.",
    }),
    after: ({ summary }) => {
      const first = summary.priorities.slice(0, 2).map((p) => p.accountName);
      if (summary.attention === 0) return { line: "Nothing here needs rescuing today.", sub: "When an account goes quiet, its tree is the first thing to show it." };
      return {
        line: `${countWord(summary.attention, true)} ${plural(summary.attention, "account is", "accounts are")} going quiet.`,
        sub: `The rest of the forest dims so they stand out. ${first.join(" and ")} ${plural(first.length, "needs", "need")} you first.`,
      };
    },
    shot: () => ({ from: { on: "territory", turn: 0.3, close: 0.7 }, to: { on: "territory", turn: 0.12, close: 0.96 } }),
    enter: () => {
      S().returnToForest();
      useTerritoryStore.setState({ filter: "all" });
    },
    cue: { at: 3.2, run: () => useTerritoryStore.setState({ filter: "attention" }) },
  },
  {
    id: "yours",
    seconds: 6,
    kicker: "Your turn",
    caption: ({ touch }) => ({
      line: "Now you can read the forest.",
      sub: `The territory is back exactly as you left it. ${touch ? "Tap" : "Click"} any tree to open its account.`,
    }),
    shot: () => ({ from: { on: "territory", turn: 0.12, close: 0.96 }, to: { on: "territory" } }),
    enter: () => {
      S().returnToForest();
      // The story is over: the viewer's own territory comes back before they take over.
      S().restoreDemoData();
      useTerritoryStore.setState({ filter: "all" });
    },
  },
];

export const LAST_SCENE = MOVIE_SCENES.length - 1;

/** Running time, in seconds, up to the last scene (which holds). */
export const MOVIE_SECONDS = MOVIE_SCENES.slice(0, LAST_SCENE).reduce((sum, s) => sum + s.seconds, 0);

/** The ideas taught by the end of scene `step`. */
export function taughtBy(step: number): KeyId[] {
  return MOVIE_SCENES.slice(0, step + 1).flatMap((s) => (s.teaches ? [s.teaches] : []));
}

/**
 * Start the film, or jump to scene `step`: the story is replayed from a clean
 * territory, with every earlier scene's change applied, and the scene's own
 * cue still to come.
 */
export function applyDemoStep(step: number) {
  const target = Math.max(0, Math.min(LAST_SCENE, step));
  const s = S();
  if (s.demo.active) s.rewindDemo();
  else s.startDemo();
  const plan = demoPlan();
  for (let i = 0; i < target; i++) {
    MOVIE_SCENES[i].enter(plan);
    MOVIE_SCENES[i].cue?.run(plan);
  }
  // Only the scene on screen should ripple, chime or announce.
  useTerritoryStore.setState({ notices: [], pulses: [], reactivations: [] });
  MOVIE_SCENES[target].enter(plan);
  useTerritoryStore.setState({ demo: { active: true, step: target }, demoPaused: false });
}

/** Move on from a scene whose cue has already played, without replaying the story. */
export function advanceDemo() {
  const s = S();
  const next = s.demo.step + 1;
  if (!s.demo.active || next > LAST_SCENE) return;
  useTerritoryStore.setState({ demo: { active: true, step: next }, notices: [] });
  MOVIE_SCENES[next].enter(demoPlan());
}

/** Everything a caption can talk about, read from the live territory. */
export function movieContext(
  s: Pick<ReturnType<typeof S>, "accounts" | "activities" | "prospectsById" | "signals" | "isTouch">,
  views: AccountView[],
  summary: TerritorySummary,
): MovieContext {
  const plan = demoPlan(s);
  const smallest = views.reduce<AccountView | undefined>(
    (min, v) => (!min || v.commercial.potentialArr < min.commercial.potentialArr ? v : min),
    undefined,
  );
  let signalTitle: string | null = null;
  if (plan.dormantUnitId) {
    for (const sig of s.signals) if (sig.businessUnitId === plan.dormantUnitId && sig.id.includes(".sig.reactivation-")) signalTitle = sig.title;
  }
  return {
    summary,
    focus: views.find((v) => v.account.id === plan.focusId),
    smallest,
    plan,
    lastMeeting: lastMeetingAt(s, plan.focusId),
    signalTitle,
    touch: s.isTouch,
  };
}

/** The stakeholder most recently met at an account, from the activity log. */
export function lastMeetingAt(
  s: Pick<ReturnType<typeof S>, "activities" | "prospectsById">,
  accountId: string,
): Prospect | null {
  for (let i = s.activities.length - 1; i >= 0; i--) {
    const a = s.activities[i];
    if (a.accountId === accountId && a.kind === "meeting" && a.prospectId) return s.prospectsById[a.prospectId] ?? null;
  }
  return null;
}
