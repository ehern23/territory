import { useTerritoryStore } from "@/store/useTerritoryStore";
import { CAVE_ARRIVAL_S } from "@/three/falcon/lair";
import type { AccountView, TerritorySummary } from "@/store/selectors";
import { STAGE_BY_MATURITY, formatMoney } from "@/domain/commercial";
import { HEALTH_HEX } from "@/domain/health";
import { followUpDraft, type Draft } from "@/domain/letter";
import { planTour, type TourPlan } from "@/domain/tour";
import type { FalconFlight } from "@/store/useFalconStore";
import { useTourStore } from "@/store/useTourStore";
import { useTrustStore } from "@/store/useTrustStore";

/**
 * The guided tour: ten scenes, about eighty seconds, led by the falcon.
 *
 * It teaches the forest's vocabulary one idea at a time (an account is a
 * tree, height is potential, branches are business units, leaves are the
 * relationship, fruit is pipeline), and shows what Territory does with a
 * seller's day: it finds the account going quiet, has the letter written,
 * waits for a yes, delivers it, and keeps a receipt. Two scenes ask the
 * viewer something and wait for the answer.
 *
 * Each scene is data: where the camera goes, where the falcon flies, what is
 * said, and at most one timed `cue` that changes the territory while the
 * viewer watches. Jumping to any scene replays the story from a clean
 * territory, so it reads the same however it is scrubbed. The viewer's own
 * data is set aside when the tour starts and is back before the last scene,
 * so the tour ends on the forest they are about to use, already in their
 * hands (see the store).
 *
 * The story follows whichever seller is active: the tree it opens on is the
 * territory's first account, and `domain/tour.ts` picks the rest.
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
  /** The quiet account, the ripening deal and the follow-ups; null only for a territory with nobody in it. */
  tour: TourPlan | null;
}

/** The five ideas the film teaches, in the order it teaches them. */
export type KeyId = "tree" | "height" | "branches" | "canopy" | "fruit";
export const MOVIE_KEY: { id: KeyId; sign: string; means: string }[] = [
  { id: "tree", sign: "Tree", means: "an account" },
  { id: "height", sign: "Height", means: "its potential" },
  { id: "branches", sign: "Branches", means: "parts of the company" },
  { id: "canopy", sign: "Leaves", means: "the relationship" },
  { id: "fruit", sign: "Fruit", means: "a deal" },
];

/**
 * Where the camera is in a scene, described by its subject rather than by
 * coordinates; `three/movieShots.ts` turns it into a pose for the real forest.
 * `turn` swings the view round its subject (radians), `close` scales the
 * distance (below 1 is nearer). `aside` leaves room for a letter or a list
 * beside the words.
 */
export type MovieFrame =
  | { on: "territory"; turn?: number; close?: number; aside?: boolean }
  | { on: "tree"; accountId: string; part: "whole" | "rise" | "crown"; turn?: number; close?: number; aside?: boolean }
  | { on: "limb"; accountId: string; unitId: string | null; turn?: number; close?: number }
  | { on: "fruit"; accountId: string; opportunityId: string | null; close?: number }
  /** The messenger, on the branch (or beside the crown) where it brings a letter for this unit. */
  | { on: "landing"; accountId: string; unitId: string | null; turn?: number; close?: number; aside?: boolean }
  /**
   * In the messenger's cave on the cliff, looking out past it over the valley
   * (a little toward this tree, if given). `outside`: the same line of sight
   * from that many metres out in the open air, where a move into the cave begins.
   */
  | { on: "lookout"; toward?: string | null; turn?: number; close?: number; outside?: number };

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
  /** The quiet account, live. */
  quiet: AccountView | undefined;
  /** The account whose deal ripens, live. */
  ripening: AccountView | undefined;
  approved: boolean | null;
  trusted: boolean | null;
  /** Touch screens are tapped, not clicked. */
  touch: boolean;
}

export interface MovieCaption {
  line: string;
  sub?: string;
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
  /** How long the scene runs. A scene that asks something then waits for the answer. */
  seconds: number;
  /** Its name on the timeline. */
  kicker: string;
  /** What the viewer is asked, if anything. */
  asks?: "letter" | "trust";
  /** List what was sent. */
  receipts?: boolean;
  /** Name the business units at the limb tips (wide screens only). */
  limbLabels?: boolean;
  /** Show the accounts' names over their trees. */
  treeLabels?: boolean;
  /** The idea this scene adds to the key, if any. */
  teaches?: KeyId;
  caption: (c: MovieContext) => MovieCaption;
  /** The caption once the cue has fired. */
  after?: (c: MovieContext) => MovieCaption;
  stats?: (c: MovieContext) => MovieStat[];
  shot: (plan: DemoPlan) => MovieShot;
  /** Where the falcon goes. */
  fly: (plan: DemoPlan, c: MovieContext) => FalconFlight;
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
  tour: null,
};

export function demoPlan(s: Pick<ReturnType<typeof S>, "accounts" | "commercial"> = S()): DemoPlan {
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
    tour: tourFor(s),
  };
}

const tours = new WeakMap<object, TourPlan | null>();
/** Worked out once per territory. */
function tourFor(s: Pick<ReturnType<typeof S>, "accounts" | "commercial">): TourPlan | null {
  if (!tours.has(s.accounts)) tours.set(s.accounts, planTour({ accounts: s.accounts }, s.commercial));
  return tours.get(s.accounts) ?? null;
}

/** The letter the tour shows: Claude's when there is one for this seller, else the built-in one. */
export function tourDraft(plan: TourPlan): Draft {
  const t = useTourStore.getState();
  if (t.draft && t.draftFor === S().profile.id) return t.draft;
  return followUpDraft(plan.rescue);
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export function countWord(n: number, capital = false) {
  const w = NUMBER_WORDS[n] ?? String(n);
  return capital ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}
const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

const tree = (accountId: string, part: "whole" | "rise" | "crown", turn: number, close: number, aside = false): MovieFrame => ({ on: "tree", accountId, part, turn, close, aside });

/** Someone on this account has answered: the leaves come back. */
function replied(accountId: string, prospectId: string) {
  useTerritoryStore.setState((s) => {
    const p = s.prospectsById[prospectId];
    return {
      daysSince: { ...s.daysSince, [accountId]: 0 },
      prospectsById: p ? { ...s.prospectsById, [prospectId]: { ...p, relationshipStatus: "meeting" } } : s.prospectsById,
    };
  });
}

/** Everyone on the deal has been met, and it moves on. */
function ripen(plan: DemoPlan) {
  const deal = plan.tour?.deal;
  if (!deal) return;
  useTerritoryStore.setState((s) => {
    const prospectsById = { ...s.prospectsById };
    for (const id of s.opportunitiesById[deal.dealId]?.stakeholderIds ?? []) {
      if (prospectsById[id]) prospectsById[id] = { ...prospectsById[id], latent: false, relationshipStatus: "meeting" };
    }
    return { prospectsById, daysSince: { ...s.daysSince, [deal.accountId]: 0 } };
  });
  S().pulseAccount(deal.accountId, "fruit");
}

/** The week's follow-ups, without the letter if the viewer kept it back: a receipt is only ever for something they said yes to. */
export function sentThisWeek(plan: DemoPlan, approved: boolean | null): TourPlan["sent"] {
  const sent = plan.tour?.sent ?? [];
  return approved === false ? sent.filter((s) => s.accountId !== plan.tour?.rescue.accountId) : sent;
}

/** A week of follow-ups: everyone written to has heard from the seller, and some have answered. */
function weekOfFollowUps(plan: DemoPlan) {
  for (const s of sentThisWeek(plan, useTourStore.getState().approved)) {
    if (s.replied) replied(s.accountId, s.contact.id);
    else useTerritoryStore.setState((st) => ({ daysSince: { ...st.daysSince, [s.accountId]: 3 } }));
    S().pulseAccount(s.accountId, "growth");
  }
}

const open = (accountId: string | undefined) => {
  if (accountId && (S().activeAccountId !== accountId || S().mode !== "account")) S().enterAccount(accountId);
  S().focusBusinessUnit(null);
};
const wide = () => {
  S().returnToForest();
  useTerritoryStore.setState({ filter: "all" });
};

/** The tree a scene is about, or the flagship in a territory too small to have a story. */
const quietId = (p: DemoPlan) => p.tour?.rescue.accountId ?? p.focusId;
const dealId = (p: DemoPlan) => p.tour?.deal.accountId ?? p.focusId;

export const MOVIE_SCENES: MovieScene[] = [
  {
    id: "territory",
    seconds: 7,
    treeLabels: true,
    kicker: "Your accounts",
    teaches: "tree",
    caption: ({ summary }) => ({
      line: "These are your accounts.",
      sub: `Every tree is a company you sell to. There are ${countWord(summary.accounts)}, worth up to ${formatMoney(summary.potential)} a year between them.`,
    }),
    shot: () => ({ from: { on: "territory", turn: -0.16, close: 0.94 }, to: { on: "territory", turn: -0.04, close: 0.84 } }),
    fly: () => ({ to: { at: "soar", accountId: null }, seconds: 5.5 }),
    enter: wide,
  },
  {
    id: "height",
    seconds: 8,
    kicker: "Height",
    teaches: "height",
    caption: ({ focus, smallest, plan }) => ({
      line: "The taller the tree, the bigger the account.",
      sub: focus
        ? `${plan.focusName} could be worth ${formatMoney(focus.commercial.potentialArr)} a year.${
            smallest && smallest.account.id !== plan.focusId ? ` ${smallest.account.name}, the shortest here, could be worth ${formatMoney(smallest.commercial.potentialArr)}.` : ""
          }`
        : undefined,
    }),
    shot: (p) => ({ from: tree(p.focusId, "rise", -0.3, 1), to: tree(p.focusId, "whole", 0.12, 1.14) }),
    fly: (p) => ({ to: { at: "tree", accountId: p.focusId }, seconds: 4.2 }),
    enter: (p) => open(p.focusId),
  },
  {
    id: "branches",
    seconds: 8,
    kicker: "Branches",
    teaches: "branches",
    limbLabels: true,
    caption: ({ plan }) => ({
      line: "Each main branch is a part of the company.",
      sub: `${plan.focusName} has ${countWord(plan.unitCount)}.`,
    }),
    after: ({ plan }) => ({
      line: `${plan.branchUnitName} is the fullest.`,
      sub: plan.dormantUnitName
        ? `It is where you have people talking. ${plan.dormantUnitName} is bare because nobody has called there yet.`
        : "It is where you have people talking. A thin branch is a part of the company nobody has called yet.",
    }),
    shot: (p) => ({
      from: tree(p.focusId, "crown", 0.4, 1.2),
      to: { on: "limb", accountId: p.focusId, unitId: p.branchUnitId, close: 1.4 },
    }),
    fly: (p) => ({ to: { at: "limb", accountId: p.focusId, unitId: p.branchUnitId }, seconds: 3.4 }),
    enter: (p) => open(p.focusId),
    cue: { at: 3.2, run: (p) => S().focusBusinessUnit(p.branchUnitId) },
  },
  {
    id: "quiet",
    seconds: 9,
    kicker: "Leaves",
    teaches: "canopy",
    caption: () => ({
      line: "The leaves show the relationship.",
      sub: "When people are talking to you, a tree is full and green.",
    }),
    after: ({ plan }) => {
      const r = plan.tour?.rescue;
      return r
        ? { line: `${r.accountName} has gone quiet.`, sub: `You last spoke to ${r.contact.first} ${r.days} days ago, and it shows.` }
        : { line: "When nobody calls, the leaves turn.", sub: "You can see it happen from across the valley." };
    },
    shot: (p) => ({ from: tree(quietId(p), "whole", -0.3, 1.16), to: tree(quietId(p), "crown", 0.05, 1.2) }),
    fly: (p) => ({ to: { at: "tree", accountId: quietId(p) }, seconds: 4.4 }),
    enter: (p) => open(quietId(p)),
    cue: { at: 4, run: (p) => S().pulseAccount(quietId(p), "wither") },
  },
  {
    id: "letter",
    seconds: 8,
    kicker: "The letter",
    asks: "letter",
    caption: ({ plan }) => ({ line: plan.tour ? `A draft for ${plan.tour.rescue.contact.first}.` : "Your draft is ready." }),
    // It brings the letter to the tree itself, and waits on a branch with it while the viewer decides.
    shot: (p) => ({ from: tree(quietId(p), "whole", 0.08, 1.08, true), to: { on: "landing", accountId: quietId(p), unitId: null, close: 1.5, aside: true } }),
    fly: (p) => ({ to: { at: "tree", accountId: quietId(p) }, seconds: 3.4, letter: true }),
    enter: (p) => open(quietId(p)),
  },
  {
    id: "sent",
    seconds: 9,
    kicker: "Delivered",
    caption: ({ plan, approved }) => {
      const r = plan.tour?.rescue;
      if (approved === false) return { line: "Then it waits.", sub: "Nothing goes out unless you say so." };
      return { line: `On its way${r ? ` to ${r.contact.first}` : ""}.`, sub: r ? `Straight to the branch where ${r.contact.first} works.` : undefined };
    },
    after: ({ plan, approved }) => {
      const r = plan.tour?.rescue;
      if (approved === false) return { line: "Then it waits.", sub: "Nothing goes out unless you say so." };
      const unit = r && S().businessUnitsById[r.contact.unitId];
      return { line: "And the leaves come back.", sub: r ? `In this demo, ${r.contact.first} replied${unit ? " from " + unit.name : ""}. Watch the health score for ${r.accountName}.` : "A simulated reply renews the relationship." };
    },
    stats: ({ quiet, approved }) => (quiet && approved !== false ? [{ label: "Health", value: quiet.health.score, format: "number", tone: HEALTH_HEX[quiet.health.band] }] : []),
    // Sent: in to where it lands, with the leaves coming back round it. Kept: the tree as it is.
    shot: (p) => ({
      from: tree(quietId(p), "whole", 0.2, 1),
      to:
        p.tour && useTourStore.getState().approved !== false
          ? { on: "landing", accountId: quietId(p), unitId: p.tour.rescue.contact.unitId ?? null, close: 2.3 }
          : tree(quietId(p), "crown", 0.42, 1.12),
    }),
    fly: (p, c) =>
      c.approved === false
        ? { to: { at: "tree", accountId: quietId(p) }, seconds: 3.8 }
        : { to: { at: "limb", accountId: quietId(p), unitId: p.tour?.rescue.contact.unitId ?? null }, seconds: 3.8, letter: true },
    enter: (p) => open(quietId(p)),
    cue: {
      at: 4,
      run: (p) => {
        if (useTourStore.getState().approved === false || !p.tour) return;
        const { contact } = p.tour.rescue;
        S().focusBusinessUnit(contact.unitId || null);
        replied(p.tour.rescue.accountId, contact.id);
        S().pulseAccount(p.tour.rescue.accountId, "growth");
      },
    },
  },
  {
    id: "fruit",
    seconds: 8.5,
    kicker: "Fruit",
    teaches: "fruit",
    caption: ({ plan }) => ({
      line: "Every fruit is a deal.",
      sub: plan.tour ? `This one is with ${plan.tour.deal.accountName}, for ${formatMoney(plan.tour.deal.value)}.` : "Each fruit is one deal in your pipeline.",
    }),
    after: ({ ripening, plan }) => {
      const opp = ripening?.opportunities.find((o) => o.opportunity.id === plan.tour?.deal.dealId);
      const stage = opp?.maturity ? STAGE_BY_MATURITY[opp.maturity] : null;
      return { line: "It ripens as the deal moves forward.", sub: stage ? `Everyone who needed to meet you has. It is now in ${stage}.` : "Ripe fruit is ready to pick." };
    },
    shot: (p) => ({
      from: { on: "fruit", accountId: dealId(p), opportunityId: p.tour?.deal.dealId ?? p.expansionOppId, close: 2.1 },
      to: { on: "fruit", accountId: dealId(p), opportunityId: p.tour?.deal.dealId ?? p.expansionOppId, close: 1.2 },
    }),
    // On a branch beside the fruit, keeping an eye on it.
    fly: (p) => ({ to: { at: "fruit", accountId: dealId(p), dealId: p.tour?.deal.dealId ?? p.expansionOppId }, seconds: 4, eyes: "forest" }),
    enter: (p) => open(dealId(p)),
    cue: { at: 3.6, run: ripen },
  },
  {
    id: "trust",
    seconds: 7,
    kicker: "Trust",
    asks: "trust",
    caption: () => ({ line: "Want me to handle follow-ups like that one?", sub: "Only to people you already know, and you’ll see every one." }),
    // Up to its lookout on the cliff, with the whole territory below, to ask.
    shot: () => ({ from: { on: "lookout", outside: 170 }, to: { on: "lookout" } }),
    // It comes in after the camera, so it never crosses the lens.
    fly: () => ({ to: { at: "lookout" }, seconds: CAVE_ARRIVAL_S }),
    enter: wide,
  },
  {
    id: "receipts",
    seconds: 8.5,
    kicker: "Receipts",
    receipts: true,
    caption: ({ plan, trusted, approved }) => {
      const n = sentThisWeek(plan, approved).length;
      return {
        line: trusted === false ? "Then I’ll keep asking." : "Then it’s already done.",
        sub: `${countWord(n, true)} ${plural(n, "follow-up", "follow-ups")} this week${trusted === false ? ", each with your yes" : ""}.`,
      };
    },
    after: ({ plan, trusted, approved }) => {
      const back = sentThisWeek(plan, approved).filter((s) => s.replied).length;
      return {
        line: trusted === false ? "Then I’ll keep asking." : "Then it’s already done.",
        sub: back ? `${countWord(back, true)} ${plural(back, "person has", "people have")} written back, and you can see where.` : "Every one has a receipt.",
      };
    },
    shot: () => ({ from: { on: "territory", turn: 0.2, close: 0.86, aside: true }, to: { on: "territory", turn: 0.3, close: 0.8, aside: true } }),
    fly: () => ({ to: { at: "soar", accountId: null }, seconds: 4 }),
    enter: wide,
    cue: { at: 2.6, run: weekOfFollowUps },
  },
  {
    id: "yours",
    seconds: 8,
    treeLabels: true,
    kicker: "Your day",
    caption: ({ summary }) => {
      const first = summary.priorities.slice(0, 2).map((p) => p.accountName);
      if (summary.attention === 0) return { line: "Nothing needs you today.", sub: "When an account goes quiet, its tree is the first to show it." };
      return {
        line: `${countWord(summary.attention, true)} ${plural(summary.attention, "account needs", "accounts need")} you today.`,
        sub: summary.attention > 1 && first.length > 1 ? `${first.join(" and ")} first.` : `${first[0]}. The rest are fine.`,
      };
    },
    shot: () => ({ from: { on: "territory", turn: 0.22, close: 0.8 }, to: { on: "territory", turn: 0.02, close: 1 } }),
    fly: (_p, { summary }) => {
      const first = summary.priorities[0]?.accountId;
      return { to: first ? { at: "tree", accountId: first } : { at: "soar", accountId: null } };
    },
    enter: () => {
      S().returnToForest();
      // The story is over: the viewer's own territory is back before they take over.
      S().restoreDemoData();
      useTerritoryStore.setState({ filter: "attention" });
    },
  },
];

export const LAST_SCENE = MOVIE_SCENES.length - 1;

/** Running time, in seconds, not counting however long the viewer takes to answer. */
export const MOVIE_SECONDS = MOVIE_SCENES.reduce((sum, s) => sum + s.seconds, 0);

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
  else {
    s.startDemo();
    useTourStore.setState({ approved: null, trusted: null });
  }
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

/** The viewer's answer to the scene on screen. */
export function answerTour(yes: boolean) {
  const asks = MOVIE_SCENES[S().demo.step]?.asks;
  if (!S().demo.active || !asks) return;
  useTourStore.setState(asks === "letter" ? { approved: yes } : { trusted: yes });
  // This yes is meant: it holds for the seller's own day too (and can be taken back there).
  if (asks === "trust" && yes) useTrustStore.getState().handle("follow-up", true);
  useTerritoryStore.setState({ demoPaused: false });
  advanceDemo();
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
  s: Pick<ReturnType<typeof S>, "accounts" | "commercial" | "isTouch">,
  views: AccountView[],
  summary: TerritorySummary,
  answers: { approved: boolean | null; trusted: boolean | null } = { approved: null, trusted: null },
): MovieContext {
  const plan = demoPlan(s);
  const smallest = views.reduce<AccountView | undefined>(
    (min, v) => (!min || v.commercial.potentialArr < min.commercial.potentialArr ? v : min),
    undefined,
  );
  const view = (id: string | undefined) => views.find((v) => v.account.id === id);
  return {
    summary,
    focus: view(plan.focusId),
    smallest,
    plan,
    quiet: view(plan.tour?.rescue.accountId),
    ripening: view(plan.tour?.deal.accountId),
    ...answers,
    touch: s.isTouch,
  };
}
