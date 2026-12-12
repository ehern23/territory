import type { Territory, Prospect } from "./types";
import type { AccountCommercial } from "./commercial";
import { computeHealth, healthBand } from "./health";
import { evaluateOpportunity } from "./opportunity";
import { formatMoney, pipelineOf } from "./commercial";
import { asContact, liveThread, warmth, type Contact } from "./letter";

/**
 * Who the guided tour is about: the account that needs a note, the deal that
 * is ready to ripen, and the follow-ups it shows receipts for.
 *
 * Worked out from the territory itself, so the tour reads true for any seller
 * and the page and the server agree on who is being written to. Pure and
 * deterministic; a story told on demo data, not a forecast.
 */

export interface TourRescue {
  accountId: string;
  accountName: string;
  contact: Contact;
  days: number;
  dealId: string | null;
  dealName: string;
  dealValue: number;
  nextStep: string;
  /** Why this one, in the order a seller would ask. */
  reasons: string[];
}

export interface TourSent {
  accountId: string;
  accountName: string;
  contact: Contact;
  replied: boolean;
}

/** A deal that visibly matures when everyone on it has been met. */
export interface TourDeal {
  accountId: string;
  accountName: string;
  dealId: string;
  dealName: string;
  value: number;
}

export interface TourPlan {
  rescue: TourRescue;
  deal: TourDeal;
  sent: TourSent[];
}

export function planTour(territory: Pick<Territory, "accounts">, commercial: Record<string, AccountCommercial>): TourPlan | null {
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
    return { account, people, c, days, health, open, visible, thread: liveThread(people), urgency: (1 - health.score / 100) * atStake };
  });

  // Among the deals that still have ripening to do, the largest, on a healthy account where possible.
  const deals = rows.flatMap((r) => {
    const met = Object.fromEntries(r.people.map((p) => [p.id, { ...p, latent: false, relationshipStatus: "meeting" as const }]));
    return r.visible
      .filter((d) => evaluateOpportunity(d.opportunity, met).maturity !== d.maturity)
      .map((d) => ({ row: r, opportunity: d.opportunity, value: r.c?.dealValues[d.opportunity.id] ?? 0 }));
  });
  const open = deals.length ? deals : rows.flatMap((r) => r.visible.map((d) => ({ row: r, opportunity: d.opportunity, value: r.c?.dealValues[d.opportunity.id] ?? 0 })));
  const well = (r: (typeof rows)[number]) => Number(["thriving", "healthy"].includes(healthBand(r.health.score)));
  const deal = open.sort((x, y) => well(y.row) - well(x.row) || y.value - x.value)[0];
  if (!deal) return null;

  // Quiet, but with someone still on the other end: the note has to go to a person who knows the seller.
  const quiet = rows.filter((r) => r !== deal.row && r.thread && r.days >= 10).sort((a, b) => b.urgency - a.urgency);
  const warm = quiet.filter((r) => r.thread && warmth(r.thread) > 1 && r.days <= 60);
  // Three weeks is when a crown visibly turns, so the tree on screen shows what the words say.
  const anyone = [...rows].filter((r) => r.thread).sort((a, b) => b.urgency - a.urgency);
  const rescue = warm.find((r) => r.days >= 20) ?? warm[0] ?? quiet[0] ?? anyone.find((r) => r !== deal.row) ?? anyone[0];
  if (!rescue?.thread) return null;

  const stake = rescue.visible[0];
  const dealValue = stake ? (rescue.c?.dealValues[stake.opportunity.id] ?? 0) : 0;
  const who = asContact(rescue.thread);

  // Once trusted, it follows up with everyone who already knows the seller, coolest first.
  const others = rows
    .filter((r) => r !== deal.row && r !== rescue && r.thread && r.days >= 7 && r.days <= 60)
    .sort((a, b) => a.health.score - b.health.score)
    .slice(0, 3);
  const warmest = [...others].sort((a, b) => b.health.score - a.health.score)[0];
  const sent: TourSent[] = [
    { accountId: rescue.account.id, accountName: rescue.account.name, contact: who, replied: true },
    ...others.map((r) => ({ accountId: r.account.id, accountName: r.account.name, contact: asContact(r.thread as Prospect), replied: r === warmest })),
  ];

  return {
    rescue: {
      accountId: rescue.account.id,
      accountName: rescue.account.name,
      contact: who,
      days: rescue.days,
      dealId: stake?.opportunity.id ?? null,
      dealName: stake?.opportunity.name ?? rescue.c?.motion ?? "where we left off",
      dealValue,
      nextStep: stake?.opportunity.nextStep ?? "",
      reasons: [
        `${rescue.days} days without a word. ${who.first} was the last person you spoke to.`,
        dealValue > 0 ? `${formatMoney(dealValue)} is still open here.` : `${formatMoney(rescue.c?.potentialArr ?? 0)} of potential here.`,
        "Of the accounts going quiet, this is the one with the most to lose.",
      ],
    },
    deal: { accountId: deal.row.account.id, accountName: deal.row.account.name, dealId: deal.opportunity.id, dealName: deal.opportunity.name, value: deal.value },
    sent,
  };
}
