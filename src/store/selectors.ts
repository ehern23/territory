"use client";

import { localDate, meetingDay, sinceWin } from "@/domain/history";
import { useMemo } from "react";
import type { Account, Activity, BusinessUnit, Prospect, Signal, Team } from "@/domain/types";
import { forestCues, type ForestCues } from "@/domain/forestCues";
import { liveSignalsByAccount, useIntelStore } from "./useIntelStore";
import { useRevenueStore } from "./useRevenueStore";
import { daysSinceDate, type AccountContext } from "@/domain/revenueContext";
import { coverageOf, type CoverageStats } from "@/domain/penetration";
import type { OpportunityState } from "@/domain/opportunity";
import { computeStrategicScore } from "@/domain/score";
import { computeHealth, needsAttention, type AccountHealth } from "@/domain/health";
import { pipelineOf, formatMoney, type AccountCommercial, type PipelineSummary } from "@/domain/commercial";
import { deterministicStrategyEngine } from "@/domain/strategy";
import {
  currentBusinessUnits,
  evaluateVisibleOpportunities,
  useTerritoryStore,
  type SampleActivity,
  type TerritoryFilter,
} from "./useTerritoryStore";

export interface BusinessUnitView {
  unit: BusinessUnit;
  coverage: CoverageStats;
  teams: { team: Team; coverage: CoverageStats; prospects: Prospect[] }[];
  prospects: Prospect[];
}

export interface NextAction {
  title: string;
  reason: string;
  activity: SampleActivity | "review-meeting" | "review-handoff";
  cta: string;
  prepareFor?: string;
  /** The live signal behind this recommendation, when there is one (shown with its source). */
  trigger?: Signal;
}

export interface AccountView {
  account: Account;
  commercial: AccountCommercial;
  score: number;
  units: BusinessUnitView[];
  coverage: CoverageStats;
  opportunities: OpportunityState[];
  health: AccountHealth;
  pipeline: PipelineSummary;
  daysSince: number;
  lastActivity: Activity | null;
  keyPeople: Prospect[];
  /** Every signal on the account: the territory's own plus today's live ones. */
  signals: Signal[];
  /** How the outside world shows in this account's corner of the forest. */
  cues: ForestCues;
  /** What the seller's own tools (CRM, call recorder) know about the account, when connected. */
  crm?: AccountContext;
  next: NextAction;
}

const FALLBACK_COMMERCIAL: AccountCommercial = {
  tier: 3,
  potentialArr: 0,
  motion: "",
  lastActivityDaysAgo: 30,
  lastActivity: "",
  dealValues: {},
};

type Slice = Pick<
  ReturnType<typeof useTerritoryStore.getState>,
  "accountsById" | "businessUnitsById" | "prospectsById" | "opportunitiesById" | "signals" | "activities" | "daysSince" | "commercial" | "bookings"
> & {
  /** Live (Exa) signals per account. Left out during the guided demo, which tells a fixed story. */
  live?: Record<string, Signal[]>;
  /** Context from the seller's CRM and call recorder, per account. Also left out during the demo. */
  crm?: Record<string, AccountContext>;
};

/** Starting Contacted status establishes one known touch. The immutable
 * roster stays separate from status edits, so the first send isn't counted twice. */
export function outreachCounts(account: Account, activities: Activity[]) {
  const counts = new Map<string, number>();
  for (const unit of account.businessUnits) {
    for (const team of unit.teams) {
      for (const p of team.prospects) if (p.relationshipStatus === "contacted") counts.set(p.id, 1);
    }
  }
  for (const a of activities) {
    if (a.accountId === account.id && a.kind === "contacted" && a.prospectId) {
      counts.set(a.prospectId, (counts.get(a.prospectId) ?? 0) + 1);
    }
  }
  return counts;
}

function isRich(p: Prospect) {
  return !/\.[pl]\d+$/.test(p.id);
}

export function buildAccountView(s: Slice, accountId: string): AccountView | null {
  const account = s.accountsById[accountId];
  if (!account) return null;
  const commercial = s.commercial[accountId] ?? FALLBACK_COMMERCIAL;
  const units = currentBusinessUnits(s, accountId).map((unit) => {
    const teams = unit.teams.map((team) => {
      const prospects = team.prospects.map((p) => s.prospectsById[p.id] ?? p);
      return { team, coverage: coverageOf(prospects), prospects };
    });
    const prospects = teams.flatMap((t) => t.prospects);
    return { unit, coverage: coverageOf(prospects), teams, prospects };
  });
  const allProspects = units.flatMap((u) => u.prospects);
  const opportunities = evaluateVisibleOpportunities(s, accountId);
  const signals = [...s.signals.filter((x) => x.accountId === accountId), ...(s.live?.[accountId] ?? [])];
  const crm = s.crm?.[accountId];
  // A connected CRM or call recorder knows the real last touch; a newer touch in the app still counts.
  const winAge = sinceWin(s.bookings, accountId, Date.now());
  const demoDays = Math.min(winAge, s.daysSince[accountId] ?? commercial.lastActivityDaysAgo);
  const daysSince = crm?.lastTouch ? Math.min(demoDays, daysSinceDate(crm.lastTouch, Date.now())) : demoDays;
  const health = computeHealth({ prospects: allProspects, opportunities, daysSinceActivity: daysSince, recentWin: winAge <= 30, signals });
  const cues = forestCues({ signals, daysSince, health: health.score, now: Date.now() });
  const pipeline = pipelineOf(opportunities, commercial.dealValues);

  let lastActivity: Activity | null = null;
  for (const a of s.activities) if (a.accountId === accountId && (!lastActivity || a.timestamp >= lastActivity.timestamp)) lastActivity = a;

  const keyPeople = allProspects
    .filter((p) => !p.latent && p.relationshipStatus !== "disqualified")
    .sort((a, b) => Number(isRich(b)) - Number(isRich(a)) || b.influence - a.influence)
    .slice(0, 5);

  const view: Omit<AccountView, "next"> = {
    account,
    commercial,
    score: computeStrategicScore(account.strategicScore),
    units,
    coverage: coverageOf(allProspects),
    opportunities,
    health,
    pipeline,
    daysSince,
    lastActivity,
    keyPeople,
    signals,
    cues,
    crm,
  };
  return { ...view, next: nextActionFor(view, s) };
}

const DAY = 86_400_000;
const STRENGTH_RANK = { strong: 3, moderate: 2, weak: 1 } as const;

/** The freshest, strongest live signal of one sentiment within `days`, if any. */
function liveTrigger(signals: Signal[], sentiment: "positive" | "negative", days: number, min: keyof typeof STRENGTH_RANK): Signal | undefined {
  const now = Date.now();
  return signals
    .filter((x) => x.evidenceType === "live" && (x.sentiment ?? "positive") === sentiment && STRENGTH_RANK[x.strength] >= STRENGTH_RANK[min])
    .filter((x) => Date.parse(x.date) <= now && now - Date.parse(x.date) <= days * DAY)
    .sort((a, b) => STRENGTH_RANK[b.strength] - STRENGTH_RANK[a.strength] || b.date.localeCompare(a.date))[0];
}

function nextActionFor(v: Omit<AccountView, "next">, s: Slice): NextAction {
  const engaged = v.keyPeople.find((p) => p.relationshipStatus === "engaged" || p.relationshipStatus === "meeting");
  // A booked meeting changes the next task. Preparing is read-only and never
  // claims that a senior contact already holds budget authority.
  const today = localDate();
  const meeting = v.units.flatMap((u) => u.prospects)
    .filter((p) => p.relationshipStatus === "meeting" && p.meetingDate && p.meetingDate >= today)
    .sort((a, b) => a.meetingDate!.localeCompare(b.meetingDate!))[0];
  if (meeting && v.daysSince <= 6) {
    return {
      title: `Prepare for ${meeting.name.split(" ")[0]}’s meeting`,
      reason: `${meeting.title} · ${meetingDay(meeting.meetingDate!)}. ${v.health.execEngaged
        ? "Confirm the decision criteria and agree on a next step."
        : "Ask who owns the budget and who else should join."}`,
      activity: "review-meeting", prepareFor: meeting.id, cta: "Review stakeholder",
    };
  }
  if (v.pipeline.count === 0 && sinceWin(s.bookings, v.account.id, Date.now()) <= 7) {
    return {
      title: "Plan the customer handoff",
      reason: "Review the last conversation, confirm what was promised and agree on a kickoff owner.",
      activity: "review-handoff", cta: "Review activity",
    };
  }
  // Live intelligence: a fresh trigger is the best reason to call, and a headwind the best reason to check in.
  const opening = liveTrigger(v.signals, "positive", 21, "strong");
  const headwind = liveTrigger(v.signals, "negative", 30, "moderate");
  if (v.daysSince > 30) {
    return {
      title: `Re-engage · ${v.daysSince} days without a touch`,
      reason: opening
        ? `${v.daysSince} days without activity, and there's a fresh reason to call: ${opening.title}.`
        : `${v.daysSince} days without activity${engaged ? `; ${engaged.name} was the last live thread` : ""}. Recency is the largest drag on health.`,
      activity: "exec-meeting",
      cta: "Book executive meeting",
      trigger: opening,
    };
  }
  if (headwind && engaged) {
    return {
      title: "Check in on the news",
      reason: `${headwind.title}. Ask ${engaged.name} what it changes for their plans before priorities move.`,
      activity: "follow-up",
      cta: "Send follow-up",
      trigger: headwind,
    };
  }
  if (opening && v.daysSince > 3) {
    const unit = opening.businessUnitId ? v.units.find((u) => u.unit.id === opening.businessUnitId)?.unit : undefined;
    return {
      title: `Act on a fresh signal${unit ? ` in ${unit.shortName ?? unit.name}` : ""}`,
      reason: `${opening.title}. New initiatives and new roles open budget; reach the owner while it is being decided.`,
      activity: "discovery-call",
      cta: "Run discovery call",
      trigger: opening,
    };
  }
  const result = deterministicStrategyEngine.analyze({
    account: v.account,
    businessUnits: v.units.map((u) => u.unit),
    prospectsById: s.prospectsById,
    opportunities: v.opportunities,
    signals: v.signals,
  });
  const move = result.primary;
  if (!v.health.execEngaged && v.health.engagedStakeholders > 0) {
    const exec = v.units
      .filter((u) => u.unit.status !== "dormant")
      .flatMap((u) => u.prospects)
      .filter((p) => !p.latent && p.influence >= 5 && p.relationshipStatus !== "engaged" && p.relationshipStatus !== "meeting" && p.relationshipStatus !== "disqualified")
      .sort((a, b) => Number(isRich(b)) - Number(isRich(a)))[0];
    return {
      title: exec ? "Earn executive sponsorship" : "Find the budget owner",
      reason: exec
        ? `${v.health.engagedStakeholders} people engaged, but no one with budget authority. ${exec.name} (${exec.title}) is the missing sponsor.`
        : `${v.health.engagedStakeholders} people engaged, but no one with budget authority yet.`,
      activity: exec ? "exec-meeting" : "multithread",
      cta: exec ? "Book executive meeting" : "Engage another stakeholder",
    };
  }
  if (move?.kind === "advance-opportunity") {
    return { title: move.title, reason: move.reason, activity: "multithread", cta: "Multithread the deal" };
  }
  if (move) {
    return { title: move.title, reason: move.reason, activity: "discovery-call", cta: "Run discovery call" };
  }
  return { title: "Keep the thread warm", reason: "No urgent gaps. A specific follow-up maintains recency.", activity: "follow-up", cta: "Send follow-up" };
}

function useSlice(): Slice {
  const accountsById = useTerritoryStore((s) => s.accountsById);
  const businessUnitsById = useTerritoryStore((s) => s.businessUnitsById);
  const prospectsById = useTerritoryStore((s) => s.prospectsById);
  const opportunitiesById = useTerritoryStore((s) => s.opportunitiesById);
  const signals = useTerritoryStore((s) => s.signals);
  const activities = useTerritoryStore((s) => s.activities);
  const daysSince = useTerritoryStore((s) => s.daysSince);
  const bookings = useTerritoryStore((s) => s.bookings);
  const commercial = useTerritoryStore((s) => s.commercial);
  const demoActive = useTerritoryStore((s) => s.demo.active);
  const byAccount = useIntelStore((s) => s.byAccount);
  const live = useMemo(() => (demoActive ? undefined : liveSignalsByAccount(byAccount)), [demoActive, byAccount]);
  const profileId = useTerritoryStore((s) => s.profile.id);
  const crmAll = useRevenueStore((s) => s.byProfile[profileId]?.accounts);
  const crm = demoActive ? undefined : crmAll;
  return useMemo(
    () => ({ accountsById, businessUnitsById, prospectsById, opportunitiesById, signals, activities, daysSince, commercial, bookings, live, crm }),
    [accountsById, businessUnitsById, prospectsById, opportunitiesById, signals, activities, daysSince, commercial, bookings, live, crm],
  );
}

/** Live view of an account: static structure + current relationship and commercial state. */
export function useAccountView(accountId: string | null): AccountView | null {
  const slice = useSlice();
  return useMemo(() => (accountId ? buildAccountView(slice, accountId) : null), [slice, accountId]);
}

/** Every account as the store has it now, for an action rather than a component. Leaves out live news and CRM context. */
export function accountViews(): AccountView[] {
  const s = useTerritoryStore.getState();
  return s.accounts.map((a) => buildAccountView(s, a.id)).filter((v): v is AccountView => v !== null);
}

/** Live views for every account, in territory order. */
export function useAccountViews(): AccountView[] {
  const slice = useSlice();
  const accounts = useTerritoryStore((s) => s.accounts);
  return useMemo(
    () => accounts.map((a) => buildAccountView(slice, a.id)).filter((v): v is AccountView => v !== null),
    [slice, accounts],
  );
}

export interface PriorityItem {
  accountId: string;
  accountName: string;
  title: string;
  reason: string;
  activity: SampleActivity | "review-meeting" | "review-handoff";
  cta: string;
  urgency: number;
  atStake: number;
}

export interface TerritorySummary {
  accounts: number;
  attention: number;
  activeOpportunities: number;
  pipeline: number;
  weighted: number;
  potential: number;
  health: number;
  priorities: PriorityItem[];
}

export function summarize(views: AccountView[]): TerritorySummary {
  let pipeline = 0;
  let weighted = 0;
  let potential = 0;
  let healthWeighted = 0;
  let active = 0;
  let attention = 0;
  for (const v of views) {
    pipeline += v.pipeline.open;
    weighted += v.pipeline.weighted;
    potential += v.commercial.potentialArr;
    healthWeighted += v.health.score * v.commercial.potentialArr;
    active += v.pipeline.count;
    if (needsAttention(v.health)) attention += 1;
  }
  const priorities = views
    .map((v) => {
      const atStake = v.pipeline.open + v.commercial.potentialArr * 0.25;
      const urgency = (1 - v.health.score / 100) * (0.6 + atStake / 4_000_000) + (v.daysSince > 30 ? 0.3 : 0);
      return {
        accountId: v.account.id,
        accountName: v.account.name,
        title: v.next.title,
        reason: v.next.reason,
        activity: v.next.activity,
        cta: v.next.cta,
        urgency,
        atStake,
      };
    })
    .sort((a, b) => b.urgency - a.urgency)
    .slice(0, 4);
  return {
    accounts: views.length,
    attention,
    activeOpportunities: active,
    pipeline,
    weighted,
    potential,
    health: potential > 0 ? Math.round(healthWeighted / potential) : 0,
    priorities,
  };
}

export function useTerritorySummary(): TerritorySummary {
  const views = useAccountViews();
  return useMemo(() => summarize(views), [views]);
}

export function matchesFilter(v: AccountView, filter: TerritoryFilter): boolean {
  switch (filter) {
    case "attention":
      return needsAttention(v.health);
    case "pipeline":
      return v.pipeline.count > 0 && v.pipeline.open >= 1_000_000;
    case "tier1":
      return v.commercial.tier === 1;
    case "growth":
      return v.cues.flush >= 0.15;
    default:
      return true;
  }
}

/** Keep the overview logos in dock order, independent of the active filter. */
export function overviewCompanies(views: AccountView[]) {
  const names = (filter: TerritoryFilter) =>
    views.filter((v) => matchesFilter(v, filter)).map((v) => v.account.name);
  return {
    attention: names("attention"),
    pipeline: names("pipeline"),
    tier1: names("tier1"),
    // A company with two live deals appears twice in Active opps.
    opportunities: views.flatMap((v) => Array<string>(v.pipeline.count).fill(v.account.name)),
  };
}

export const FILTER_LABEL: Record<TerritoryFilter, string> = {
  all: "All accounts",
  attention: "Needs attention",
  pipeline: "$1M+ pipeline",
  tier1: "Tier 1",
  growth: "New growth",
};

export { formatMoney };

// Development-only handle for runtime inspection.
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __accountView?: unknown }).__accountView = (id: string) =>
    buildAccountView(
      {
        ...useTerritoryStore.getState(),
        live: liveSignalsByAccount(useIntelStore.getState().byAccount),
        crm: useRevenueStore.getState().byProfile[useTerritoryStore.getState().profile.id]?.accounts,
      },
      id,
    );
}
