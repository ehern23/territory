import type { Territory, Prospect } from "./types";
import type { AccountCommercial } from "./commercial";
import { computeHealth, healthBand } from "./health";
import { evaluateOpportunity } from "./opportunity";
import { formatMoney, pipelineOf } from "./commercial";

/**
 * The morning round: what Territory would put in front of a seller today.
 *
 * Everything the round says is worked out here from the territory itself, so
 * it reads true for any seller, and the page and the server agree on who is
 * being written to. Pure and deterministic. The round is a story told on demo
 * data, not a forecast.
 */

export interface RoundContact {
  id: string;
  name: string;
  /** Given name, for a greeting. */
  first: string;
  title: string;
  /** What this person cares about (seller's hypothesis). */
  cares: string;
}

export interface RoundRescue {
  accountId: string;
  accountName: string;
  contact: RoundContact;
  days: number;
  dealId: string | null;
  dealName: string;
  dealValue: number;
  nextStep: string;
  /** Why this one, in the order a seller would ask. */
  reasons: string[];
}

export interface RoundSent {
  accountId: string;
  accountName: string;
  contact: RoundContact;
  replied: boolean;
  /** Day of the story it went out. */
  day: number;
}

export interface RoundWin {
  accountId: string;
  accountName: string;
  dealId: string;
  dealName: string;
  value: number;
}

/** The quarter in dollars. `pace` is where the seller should be on the story's last day. */
export interface RoundQuota {
  target: number;
  before: number;
  after: number;
  pace: number;
}

export interface RoundPlan {
  rescue: RoundRescue;
  win: RoundWin;
  sent: RoundSent[];
  quota: RoundQuota;
}

/** The three Mondays the round visits. */
export const ROUND_DAYS = [1, 8, 29] as const;
const QUARTER_DAYS = 91;
const SYNTHETIC = /\.[pl]\d+$/;

const given = (name: string) => name.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/, "").split(/\s+/)[0];

/** Two significant figures: a quota is a round number. */
function roundMoney(v: number) {
  if (v <= 0) return 0;
  const step = 10 ** (Math.floor(Math.log10(v)) - 1);
  return Math.round(v / step) * step;
}

const WARMTH: Partial<Record<Prospect["relationshipStatus"], number>> = { meeting: 3, engaged: 2, contacted: 1 };
const warmth = (p: Prospect) => WARMTH[p.relationshipStatus] ?? 0;

/** The person the thread is with: whoever has actually talked to us, warmest first. */
function liveThread(people: Prospect[]): Prospect | undefined {
  return people
    .filter((p) => !p.latent && warmth(p) > 0)
    .sort(
      (a, b) =>
        Number(SYNTHETIC.test(a.id)) - Number(SYNTHETIC.test(b.id)) ||
        warmth(b) - warmth(a) ||
        b.influence - a.influence ||
        a.name.localeCompare(b.name),
    )[0];
}

/** Archetype people carry a note about how they were generated, which is no use in a briefing. */
const cares = (p: Prospect) => (/^Generated /.test(p.hypothesis) ? "Runs this day to day. Bring specifics, not an overview." : p.hypothesis);
const asContact = (p: Prospect): RoundContact => ({ id: p.id, name: p.name, first: given(p.name), title: p.title, cares: cares(p) });

export function planRound(territory: Pick<Territory, "accounts">, commercial: Record<string, AccountCommercial>): RoundPlan | null {
  const rows = territory.accounts.map((account) => {
    const people = account.businessUnits.flatMap((bu) => bu.teams.flatMap((t) => t.prospects));
    const byId = Object.fromEntries(people.map((p) => [p.id, p]));
    const deals = account.opportunities.map((o) => evaluateOpportunity(o, byId));
    const c = commercial[account.id];
    const days = c?.lastActivityDaysAgo ?? 30;
    const health = computeHealth({ prospects: people, opportunities: deals, daysSinceActivity: days, signals: account.signals });
    const open = pipelineOf(deals, c?.dealValues ?? {}).open;
    const visible = deals
      .filter((d) => d.maturity)
      .sort((a, b) => (c?.dealValues[b.opportunity.id] ?? 0) - (c?.dealValues[a.opportunity.id] ?? 0));
    const atStake = open + (c?.potentialArr ?? 0) * 0.25;
    return { account, c, days, health, open, visible, thread: liveThread(people), urgency: (1 - health.score / 100) * atStake };
  });

  const withDeals = rows.filter((r) => r.visible.length > 0);
  const win =
    withDeals.filter((r) => healthBand(r.health.score) === "thriving").sort((a, b) => b.open - a.open)[0] ??
    [...withDeals].sort((a, b) => b.health.score - a.health.score)[0];
  if (!win) return null;

  // Quiet, but with someone still on the other end: the note has to go to a person who knows the seller.
  const quiet = rows.filter((r) => r !== win && r.thread && r.days >= 10).sort((a, b) => b.urgency - a.urgency);
  const warm = quiet.filter((r) => r.thread && warmth(r.thread) > 1 && r.days <= 60);
  // Three weeks is when a crown visibly turns, so the tree on screen shows what the words say.
  const rescue = warm.find((r) => r.days >= 20) ?? warm[0] ?? quiet[0];
  if (!rescue?.thread) return null;

  const deal = rescue.visible[0];
  const dealValue = deal ? (rescue.c?.dealValues[deal.opportunity.id] ?? 0) : 0;
  const who = asContact(rescue.thread);

  // Once trusted, it follows up with everyone who already knows the seller, coolest first.
  const others = rows
    .filter((r) => r !== win && r !== rescue && r.thread && r.days >= 7 && r.days <= 60)
    .sort((a, b) => a.health.score - b.health.score)
    .slice(0, 3);
  const warmest = [...others].sort((a, b) => b.health.score - a.health.score)[0];
  const sent: RoundSent[] = [
    { accountId: rescue.account.id, accountName: rescue.account.name, contact: who, replied: true, day: 12 },
    ...others.map((r, i) => ({
      accountId: r.account.id,
      accountName: r.account.name,
      contact: asContact(r.thread as Prospect),
      replied: r === warmest,
      day: [15, 19, 24][i],
    })),
  ];

  const winDeal = win.visible[0].opportunity;
  const value = win.c?.dealValues[winDeal.id] ?? win.open;
  const target = roundMoney(value * 1.6);
  const before = roundMoney(value * 0.25);

  return {
    rescue: {
      accountId: rescue.account.id,
      accountName: rescue.account.name,
      contact: who,
      days: rescue.days,
      dealId: deal?.opportunity.id ?? null,
      dealName: deal?.opportunity.name ?? rescue.c?.motion ?? "where we left off",
      dealValue,
      nextStep: deal?.opportunity.nextStep ?? "",
      reasons: [
        `${rescue.days} days without a word. ${who.first} was the last person you spoke to.`,
        dealValue > 0 ? `${formatMoney(dealValue)} is still open here.` : `${formatMoney(rescue.c?.potentialArr ?? 0)} of potential here.`,
        "Of the accounts going quiet, this one has the most to lose.",
      ],
    },
    win: { accountId: win.account.id, accountName: win.account.name, dealId: winDeal.id, dealName: winDeal.name, value },
    sent,
    quota: { target, before, after: before + value, pace: (target * ROUND_DAYS[2]) / QUARTER_DAYS },
  };
}

/* ------------------------------------------------------------------------ */
/* The follow-up                                                             */
/* ------------------------------------------------------------------------ */

/** A phrase in the letter and the fact it rests on, so every claim can be checked. */
export interface DraftFact {
  phrase: string;
  source: string;
}

export interface RoundDraft {
  subject: string;
  paragraphs: string[];
  facts: DraftFact[];
  /** Who wrote it: Claude just now, or the built-in example. */
  by: "claude" | "example";
}

export function quietFor(days: number): string {
  if (days >= 45) return "more than a month";
  if (days >= 27) return "about a month";
  if (days >= 18) return "a few weeks";
  return "a couple of weeks";
}

/** The built-in letter: used when no key is set, or Claude is slow or declines. */
export function exampleDraft(rescue: RoundRescue): RoundDraft {
  const quiet = quietFor(rescue.days);
  // Quoted, because a deal's name is a title and rarely fits a sentence.
  const topic = `“${rescue.dealName}”`;
  return {
    subject: `Picking up: ${rescue.dealName}`,
    paragraphs: [
      `It has been ${quiet} since we last spoke, and I would like to pick ${topic} back up.`,
      `Rather than send you another overview, I would suggest one small test with a clear result, so your team at ${rescue.accountName} can judge it on its own terms.`,
      "Would 20 minutes next week be useful?",
    ],
    facts: [
      { phrase: quiet, source: `Last activity ${rescue.days} days ago` },
      { phrase: topic, source: "The open deal on this account" },
    ],
    by: "example",
  };
}
