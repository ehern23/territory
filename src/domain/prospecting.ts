import type { Persona, Prospect } from "./types";
import { matchUnit, type IntelAccount } from "./intel";

/**
 * Prospecting with web search: find the real people behind an account's
 * buying committee from their public professional profiles, the way a seller
 * would in a sales-intelligence tool, and turn them into prospects on the map.
 *
 * What it can and cannot do (Exa people search, checked December 2026):
 * - finds public LinkedIn profiles: name, headline (title and employer), location;
 * - does not return email addresses or phone numbers; this replaces the
 *   searching, not a contact-data provider.
 *
 * A profile is only kept when its headline names the account as the person's
 * employer and does not mark it as a former one ("ex-", "former", "previously").
 */

export interface PeopleQuery {
  persona: string;
  query: string;
  numResults: number;
}

export interface PersonHit {
  url: string;
  title?: string | null;
  text?: string | null;
}

export interface PersonLead {
  /** Stable: derived from the profile address. */
  id: string;
  name: string;
  headline: string;
  location?: string;
  url: string;
  /** The seller persona (buyer title) that found them. */
  searchedFor: string;
  persona: Persona;
  influence: 1 | 2 | 3 | 4 | 5;
  businessUnitId?: string;
}

/** One search per buyer persona, capped at five personas. */
export function peopleQueries(account: Pick<IntelAccount, "name">, personas: string[]): PeopleQuery[] {
  const seen = new Set<string>();
  return personas
    .map((p) => p.trim())
    .filter((p) => p.length > 1 && !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase()))
    .slice(0, 5)
    .map((persona) => ({ persona, query: `${persona} at ${account.name}`, numResults: 5 }));
}

const compact = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
/** First words too common to identify an employer on their own. */
const GENERIC = new Set(["american", "general", "united", "first", "national", "global", "international", "the", "bank", "royal", "new"]);

/** The ways a headline may name the company: "JPMorgan Chase" → jpmorganchase, jpmorgan. */
export function employerKeys(company: string): string[] {
  const keys = [compact(company)];
  const words = company.split(/[\s&,.]+/).filter(Boolean);
  if (words.length > 1) {
    const first = words[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    if (first.length >= 5 && !GENERIC.has(first)) keys.push(first);
  }
  return keys.filter((k) => k.length >= 2);
}

/**
 * True when the headline names the company as a current employer. Headlines
 * are read in segments ("CTO @ Acme | ex-Globex | Speaker"): the company must
 * appear in a segment that doesn't call it former.
 */
export function worksAt(headline: string, company: string): boolean {
  const keys = employerKeys(company);
  const FORMER = /\b(former|formerly|previously|past|retired)\b|\bex[- ]/i;
  return headline
    .split(/\s*[|•·;]\s*|,\s+(?=former|ex[- ]|previously)/i)
    .some((seg) => keys.some((k) => compact(seg).includes(k)) && !FORMER.test(seg));
}

/** Name, headline and location from an Exa people result ("# Name\n\nHeadline\n\nCity, Country"). */
export function parseProfile(hit: PersonHit): { name: string; headline: string; location?: string } | null {
  const lines = (hit.text ?? "")
    .split("\n")
    .map((l) => l.replace(/^#+\s*/, "").trim())
    .filter(Boolean);
  const name = (hit.title ?? lines[0] ?? "").replace(/\s*[|–-]\s*LinkedIn.*$/i, "").trim();
  if (!name || name.length > 80) return null;
  const rest = lines[0] === name ? lines.slice(1) : lines;
  const headline = rest[0] ?? "";
  const loc = rest[1];
  const location = loc && /,|\bArea\b|\(\w{2}\)|United States|Kingdom|India/.test(loc) && !/connections|followers/i.test(loc) ? loc : undefined;
  return { name, headline: headline.slice(0, 200), location };
}

/** Seniority from a title: 5 for the C-suite down to 1 for individual contributors. */
export function influenceOf(title: string): 1 | 2 | 3 | 4 | 5 {
  // "Vice President" is not the president.
  const t = title.toLowerCase().replace(/\bvice[- ]president\b/g, "vp");
  if (/\b(chief|ceo|cto|cio|cfo|coo|cdo|cdao|ciso|cmo|cpo|president|founder)\b/.test(t)) return 5;
  if (/\b(evp|svp|executive vice president|senior vice president|managing director|head of|general manager|partner)\b/.test(t)) return 4;
  if (/\b(vp|vice president|director)\b/.test(t)) return 3;
  if (/\b(manager|lead|principal|staff|architect)\b/.test(t)) return 2;
  return 1;
}

/** The buying-committee role a title most likely plays. */
export function personaOf(title: string): Persona {
  const t = title.toLowerCase();
  if (/\b(security|ciso|risk|trust|compliance)\b/.test(t)) return "Security";
  if (/\b(procurement|sourcing|purchasing|vendor management)\b/.test(t)) return "Procurement";
  if (/\b(cfo|finance|financial|treasury|controller)\b/.test(t)) return "Economic Buyer";
  const level = influenceOf(title);
  if (level === 5) return "Executive Sponsor";
  if (/\b(engineer|engineering|architect|developer|platform|infrastructure|data|ai|ml|technology|technical|it)\b/.test(t)) {
    return level >= 3 ? "Technical Buyer" : /\bdeveloper|engineer\b/.test(t) ? "Developer" : "Champion";
  }
  return level >= 4 ? "Economic Buyer" : level >= 2 ? "Champion" : "Influencer";
}

function idFor(url: string) {
  const m = /linkedin\.com\/in\/([^/?#]+)/i.exec(url);
  return (m ? m[1] : url.replace(/^https?:\/\//, "")).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 60);
}

/**
 * Profiles for one persona search → leads at this account. Off-company and
 * former employees are dropped; duplicates (the same person found by two
 * personas) are kept once, by the first persona that found them.
 */
export function leadsFromHits(account: IntelAccount, persona: string, hits: PersonHit[]): PersonLead[] {
  const out: PersonLead[] = [];
  for (const h of hits) {
    if (!/linkedin\.com\/in\//i.test(h.url)) continue;
    const p = parseProfile(h);
    if (!p || !p.headline || !worksAt(p.headline, account.name)) continue;
    out.push({
      id: idFor(h.url),
      name: p.name,
      headline: p.headline,
      location: p.location,
      url: h.url.startsWith("http") ? h.url : `https://${h.url}`,
      searchedFor: persona,
      persona: personaOf(p.headline),
      influence: influenceOf(p.headline),
      businessUnitId: matchUnit(p.headline, account.units, account.name),
    });
  }
  return out;
}

/** All personas' leads: one per person, most senior first, capped. */
export function rankLeads(leads: PersonLead[], max = 12): PersonLead[] {
  const byId = new Map<string, PersonLead>();
  for (const l of leads) if (!byId.has(l.id)) byId.set(l.id, l);
  return [...byId.values()].sort((a, b) => b.influence - a.influence || a.name.localeCompare(b.name)).slice(0, max);
}

/**
 * A lead as a prospect on the map: placed in the unit its headline matches
 * (else the first active unit), marked researched, sourced to the profile.
 */
export function leadToProspect(
  lead: PersonLead,
  accountId: string,
  units: { id: string; status: string; teams: { id: string }[] }[],
): Prospect | null {
  const unit = units.find((u) => u.id === lead.businessUnitId && u.teams.length) ?? units.find((u) => u.status !== "dormant" && u.teams.length);
  if (!unit) return null;
  return {
    id: `${accountId}.web.${lead.id}`,
    name: lead.name,
    title: lead.headline.split(/\s[|•·]\s/)[0].slice(0, 90),
    accountId,
    businessUnitId: unit.id,
    teamId: unit.teams[0].id,
    persona: lead.persona,
    influence: lead.influence,
    relationshipStatus: "researched",
    priority: lead.influence >= 4 ? "high" : lead.influence >= 3 ? "medium" : "low",
    hypothesis: `Found by searching for ${lead.searchedFor}. ${lead.headline}`,
    painPoints: [],
    signals: [],
    notes: [lead.location ? `Based in ${lead.location}.` : "Location not listed."],
    nextAction: "Read their recent posts, then send a specific first note.",
    evidenceType: "live",
    sourceUrl: lead.url,
    sourceLabel: "LinkedIn profile",
  };
}
