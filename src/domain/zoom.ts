import type { AccountView } from "@/store/selectors";
import { HEALTH_LABEL } from "./health";
import { formatDeal, formatMoney, isOpenDeal } from "./commercial";
import { maturityRank } from "./opportunity";
import type { OpportunityMaturity } from "./types";

/**
 * The unbroken zoom: the whole territory, one account, one branch of it, and
 * a single deal's fruit, in one camera move. This file is what the zoom says
 * and when; `three/zoomPath.ts` is where the camera goes.
 */

export interface ZoomPlan {
  accountId: string;
  unitId: string;
  dealId: string;
  value: number;
  maturity: OpportunityMaturity;
}

export const ZOOM_STOPS = ["Territory", "Account", "Branch", "Deal"] as const;
export const LAST_STOP = ZOOM_STOPS.length - 1;

/** Seconds from one stop to the next, and how much of the pace is kept while passing one. */
const LEG = 6.4;
const CREEP = 0.1;
export const ZOOM_SECONDS = LEG * LAST_STOP;

/**
 * The deal worth zooming in on: the furthest along, and of those the largest.
 * Inside an account, one of its own. Null when nothing is open.
 */
export function planZoom(views: AccountView[], accountId?: string | null): ZoomPlan | null {
  let best: ZoomPlan | null = null;
  for (const v of views) {
    if (accountId && v.account.id !== accountId) continue;
    for (const o of v.opportunities) {
      if (!o.maturity || !isOpenDeal(o.maturity)) continue;
      const value = v.commercial.dealValues[o.opportunity.id] ?? 500_000;
      const ahead = best ? maturityRank(o.maturity) - maturityRank(best.maturity) || value - best.value : 1;
      if (ahead > 0) best = { accountId: v.account.id, unitId: o.opportunity.businessUnitId, dealId: o.opportunity.id, value, maturity: o.maturity };
    }
  }
  return best ?? (accountId ? planZoom(views) : null);
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What is said at each stop, from the same views the panels read. Null when the deal is no longer there. */
export function zoomCaption(stop: number, plan: ZoomPlan, views: AccountView[]): { line: string; sub: string } | null {
  if (stop <= 0) {
    const open = views.reduce((n, v) => n + v.pipeline.open, 0);
    return { line: "Everything you sell to.", sub: `${plural(views.length, "account")}, ${formatMoney(open)} in open pipeline. Each of the giants is one account.` };
  }
  const v = views.find((x) => x.account.id === plan.accountId);
  if (!v) return null;
  if (stop === 1) {
    return { line: v.account.name, sub: `${HEALTH_LABEL[v.health.band]}, with ${formatMoney(v.commercial.potentialArr)} a year in potential. Its ${plural(v.units.length, "branch", "branches")} are the parts of the company.` };
  }
  const deals = v.opportunities.filter((o) => o.opportunity.businessUnitId === plan.unitId && o.maturity && isOpenDeal(o.maturity));
  if (stop === 2) {
    const worth = deals.reduce((n, o) => n + (v.commercial.dealValues[o.opportunity.id] ?? 0), 0);
    const unit = v.units.find((u) => u.unit.id === plan.unitId);
    return { line: unit?.unit.name ?? v.account.name, sub: `One branch of ${v.account.name}. ${plural(deals.length, "deal")} growing here${worth ? `, worth ${formatMoney(worth)}` : ""}.` };
  }
  const deal = v.opportunities.find((o) => o.opportunity.id === plan.dealId);
  if (!deal) return null;
  const next = deal.opportunity.nextStep.trim().replace(/\.$/, "");
  return { line: deal.opportunity.name, sub: `${formatDeal(plan.value)}, ${deal.opportunity.stage.toLowerCase()}.${next ? ` Next: ${next}.` : ""}` };
}

/**
 * How far in the zoom is (0 the territory, 3 the fruit) at a given second. It
 * eases past each stop so there is time to read, but never quite stands still.
 */
export function zoomProgress(t: number): number {
  const x = Math.min(LAST_STOP, Math.max(0, t / LEG));
  const i = Math.min(LAST_STOP - 1, Math.floor(x));
  const f = x - i;
  const eased = f * f * f * (f * (f * 6 - 15) + 10);
  return i + eased * (1 - CREEP) + f * CREEP;
}

/** The second at which a stop is reached. */
export const stopTime = (stop: number) => Math.min(LAST_STOP, Math.max(0, stop)) * LEG;

/** The stop being talked about: the next one takes over once the camera is most of the way there. */
export const stopAt = (t: number) => Math.min(LAST_STOP, Math.floor(zoomProgress(t) + 0.42));

/** A round length that spans a readable part of the screen, as on a map. */
export function scaleBar(metresPerPixel: number, room = 120): { metres: number; px: number; label: string } {
  const most = Math.max(1e-6, metresPerPixel * room);
  const ten = 10 ** Math.floor(Math.log10(most));
  const metres = [5, 2, 1].map((k) => k * ten).find((m) => m <= most) ?? ten;
  const label = metres >= 1000 ? `${metres / 1000} km` : metres >= 1 ? `${metres} m` : `${Math.round(metres * 100)} cm`;
  return { metres, px: metres / metresPerPixel, label };
}
