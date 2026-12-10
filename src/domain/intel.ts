import type { Signal, SignalLane, SignalSentiment, SignalStrength, SignalType } from "./types";

/**
 * Live account intelligence: what to ask the web about each account, and how
 * to turn what comes back into the app's own `Signal`s.
 *
 * Pure and provider-agnostic. The search provider (Exa, on the server) only
 * has to return `WebHit`s; everything that decides what a hit *means* —
 * relevance, kind, helps-or-hurts, strength — lives here and is tested.
 *
 * Coverage, as checked against Exa in December 2026:
 * - news, company newsrooms and press wires: yes;
 * - careers pages and job boards: yes (individual postings);
 * - public LinkedIn posts by company leaders: yes (linkedin.com/posts/…);
 * - X / Twitter: no. Exa retired its tweet category and an x.com domain
 *   filter returns nothing, so leader posts here come from LinkedIn only.
 */

export interface WebHit {
  url: string;
  title?: string | null;
  publishedDate?: string | null;
  author?: string | null;
  /** A short passage from the page (Exa highlights). */
  text?: string | null;
}

export interface IntelQuery {
  lane: SignalLane;
  query: string;
  category?: "news";
  includeDomains?: string[];
  /** ISO date: nothing older is asked for. */
  startPublishedDate: string;
  numResults: number;
}

export interface IntelAccount {
  id: string;
  name: string;
  ticker?: string;
  /** Business units, so a signal can land on the right limb. */
  units?: { id: string; name: string; shortName?: string }[];
}

const DAY = 86_400_000;

/** How far back each lane looks. */
export const LANE_WINDOW_DAYS: Record<SignalLane, number> = { buying: 90, hiring: 60, leaders: 60 };

/** Signals older than this are dropped outright, whatever the provider returns. */
export const MAX_AGE_DAYS = 120;

function isoDaysAgo(now: number, days: number) {
  return new Date(now - days * DAY).toISOString().slice(0, 10) + "T00:00:00.000Z";
}

/**
 * Three searches per account: company news for buying signals (and the
 * headwinds that come with them), its job postings, and its leaders' public
 * LinkedIn posts. `focus` is the seller's category, so hiring results lean
 * toward roles that imply a need for what they sell.
 */
export function intelQueries(account: Pick<IntelAccount, "name">, now: number, focus?: string): IntelQuery[] {
  const name = account.name;
  return [
    {
      lane: "buying",
      query: `${name} news: funding, acquisition, partnership, new initiative, expansion, executive appointment or layoffs`,
      category: "news",
      startPublishedDate: isoDaysAgo(now, LANE_WINDOW_DAYS.buying),
      numResults: 10,
    },
    {
      lane: "hiring",
      query: `${name} careers job opening${focus ? ` ${focus}` : ""}`,
      startPublishedDate: isoDaysAgo(now, LANE_WINDOW_DAYS.hiring),
      numResults: 10,
    },
    {
      lane: "leaders",
      query: `${name} executive leader post`,
      includeDomains: ["linkedin.com"],
      startPublishedDate: isoDaysAgo(now, LANE_WINDOW_DAYS.leaders),
      numResults: 6,
    },
  ];
}

/* ------------------------------------------------------------------------ */
/* Relevance                                                                 */
/* ------------------------------------------------------------------------ */

const compact = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

/**
 * True when a hit is really about this company: its name appears in the title,
 * passage or address (careers.walmart.com counts), or its ticker appears in
 * capitals. Neural search returns near misses; this keeps them out.
 */
export function mentionsCompany(hit: WebHit, account: Pick<IntelAccount, "name" | "ticker">): boolean {
  const name = compact(account.name);
  if (name.length < 2) return false;
  const haystack = compact(`${hit.title ?? ""} ${hit.text ?? ""}`);
  if (haystack.includes(name)) return true;
  let host = "";
  try {
    host = compact(new URL(hit.url).hostname);
  } catch {
    return false;
  }
  if (host.includes(name)) return true;
  // LinkedIn post slugs carry the author and topic, not always the company.
  if (/linkedin\.com\/posts\//.test(hit.url) && compact(hit.url).includes(name)) return true;
  if (account.ticker && account.ticker.length >= 2) {
    const re = new RegExp(`\\b${account.ticker.replace(/[^A-Za-z]/g, "")}\\b`);
    if (re.test(`${hit.title ?? ""} ${hit.text ?? ""}`)) return true;
  }
  return false;
}

/* ------------------------------------------------------------------------ */
/* Classification                                                            */
/* ------------------------------------------------------------------------ */

interface Rule {
  type: SignalType;
  sentiment: SignalSentiment;
  /** 0-1: how much this kind of event matters to a seller. */
  weight: number;
  test: RegExp;
}

/** First match wins, so the more specific and more consequential rules come first. */
const RULES: Rule[] = [
  { type: "workforce-reduction", sentiment: "negative", weight: 0.9, test: /\b(lay ?offs?|laid off|job cuts?|cut(?:ting|s)? (?:\d[\d,]* )?(?:jobs|roles|positions)|eliminat\w+ .{0,30}(?:jobs|roles|positions)|reduc\w+ (?:its )?(?:workforce|headcount|roles)|hiring freeze|restructur\w+ .{0,60}(?:jobs|roles|workforce|headcount|employees))\b/i },
  { type: "executive-change", sentiment: "neutral", weight: 0.85, test: /\b(steps? down|stepping down|to depart|departs|resign\w*|retire\w*|ousted)\b/i },
  { type: "executive-change", sentiment: "positive", weight: 0.85, test: /\b(appoint\w*|names? .{0,40}(?:chief|ceo|cto|cio|cfo|president|head|svp|evp)|joins? as|new (?:chief|ceo|cto|cio|cfo|president)|promot\w+ to|hires? .{0,30}(?:chief|ceo|cto|cio|cfo|head))\b/i },
  { type: "funding", sentiment: "positive", weight: 0.8, test: /\b(raises?|raised|funding round|series [a-f]\b|invest\w* \$|\$[\d.,]+ ?(?:m|b|million|billion) (?:investment|deal|commitment)|backs .{0,20}\$|capital expenditure|capex)\b/i },
  { type: "acquisition", sentiment: "positive", weight: 0.8, test: /\b(acquir\w+|acquisition|merger|to buy|buys)\b/i },
  { type: "vendor-evaluation", sentiment: "positive", weight: 0.85, test: /\b(rfp|request for proposals?|vendor (?:selection|evaluation)|evaluat\w+ (?:vendors|platforms|providers|solutions)|selects? .{0,40}(?:platform|provider|vendor|partner)|chooses .{0,40}(?:platform|provider|vendor)|pilot\w* (?:with|of))\b/i },
  { type: "earnings-priority", sentiment: "negative", weight: 0.6, test: /\b(earnings|quarter|revenue|guidance|outlook|profit)\b.{0,80}\b(fall|falls|fell|declin\w+|miss\w*|drops?|slump\w*|cuts?|warns?|weak\w*)\b/i },
  { type: "earnings-priority", sentiment: "positive", weight: 0.5, test: /\b(earnings|quarter|revenue|guidance|outlook|profit)\b.{0,80}\b(beats?|rises?|rose|record|grows?|grew|raises?|strong\w*|tops?)\b/i },
  { type: "ai-initiative", sentiment: "positive", weight: 0.7, test: /\b(ai|a\.i\.|artificial intelligence|generative|genai|agentic|agents?|machine learning|llms?)\b/i },
  { type: "platform-migration", sentiment: "positive", weight: 0.65, test: /\b(migrat\w+|moderniz\w+|re-?platform\w*|cloud transformation|digital transformation)\b/i },
  { type: "market-expansion", sentiment: "positive", weight: 0.6, test: /\b(expand\w*|expansion|opens? (?:a )?new|new (?:market|stores?|region|hub|campus|office|headquarters)|enters?)\b/i },
  // Partnerships show momentum but rarely a purchase: below launches and expansion in weight.
  { type: "market-expansion", sentiment: "positive", weight: 0.45, test: /\b(partners? with|partnership|teams? up with|joins? forces|signs? (?:a )?(?:deal|agreement))\b/i },
  { type: "product-launch", sentiment: "positive", weight: 0.55, test: /\b(launch\w*|unveil\w*|introduc\w+|rolls? out|debuts?)\b/i },
];

export interface Classification {
  type: SignalType;
  sentiment: SignalSentiment;
  weight: number;
}

/** What kind of event a passage describes, and whether it helps or hurts the seller. */
export function classify(text: string, lane: SignalLane): Classification | null {
  // A job posting is a hiring signal whatever the role is about.
  if (lane === "hiring") return { type: "hiring-surge", sentiment: "positive", weight: 0.6 };
  for (const r of RULES) if (r.test.test(text)) {
    if (lane === "leaders") return { type: "leadership-post", sentiment: r.sentiment === "negative" ? "negative" : "positive", weight: 0.5 + r.weight * 0.3 };
    return { type: r.type, sentiment: r.sentiment, weight: r.weight };
  }
  if (lane === "leaders") return { type: "leadership-post", sentiment: "neutral", weight: 0.4 };
  // A news item that matches nothing is not a signal a seller can act on.
  return null;
}

/* ------------------------------------------------------------------------ */
/* Strength and recency                                                      */
/* ------------------------------------------------------------------------ */

/** 1 today, 0.5 two weeks ago, and so on: fresh news counts most. */
export function recencyFactor(ageDays: number, halfLife = 14): number {
  return Math.pow(0.5, Math.max(0, ageDays) / halfLife);
}

export function strengthOf(weight: number, ageDays: number): SignalStrength {
  const v = weight * (0.35 + 0.65 * recencyFactor(ageDays, 21));
  if (v >= 0.62) return "strong";
  if (v >= 0.38) return "moderate";
  return "weak";
}

function ageInDays(date: string | null | undefined, now: number): number | null {
  if (!date) return null;
  const t = Date.parse(date);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, (now - t) / DAY);
}

/* ------------------------------------------------------------------------ */
/* Business-unit matching                                                    */
/* ------------------------------------------------------------------------ */

const STOP = new Set(["and", "the", "for", "with", "of", "inc", "group", "global", "corporate", "team", "teams", "services", "division", "business", "unit", "company", "new", "its", "senior", "staff", "lead", "manager", "director"]);
/** Words a passage may use for a unit's function, beyond the unit's own name. */
const SYNONYMS: Record<string, string[]> = {
  technology: ["engineering", "software", "tech", "platform", "developer", "cloud"],
  engineering: ["software", "developer", "platform", "technology"],
  data: ["ai", "machine", "learning", "analytics", "ml"],
  ai: ["data", "machine", "learning", "ml", "genai", "generative", "agentic"],
  security: ["cyber", "cybersecurity", "risk", "trust"],
  payments: ["payment", "fintech", "checkout", "commerce"],
  finance: ["cfo", "treasury", "accounting", "financial"],
  marketing: ["brand", "advertising", "media"],
  digital: ["ecommerce", "online", "app", "web"],
  people: ["hr", "talent", "workforce"],
  supply: ["logistics", "fulfillment", "distribution"],
};

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOP.has(w));
}

/** The business unit a passage most plausibly concerns, if any shares meaningful words with it. */
export function matchUnit(text: string, units: IntelAccount["units"], company = ""): string | undefined {
  if (!units?.length) return undefined;
  const own = new Set(tokens(company));
  const words = new Set(tokens(text).filter((w) => !own.has(w)));
  let best: { id: string; score: number } | null = null;
  for (const u of units) {
    let score = 0;
    for (const t of tokens(`${u.name} ${u.shortName ?? ""}`)) {
      if (own.has(t)) continue;
      if (words.has(t)) score += 2;
      for (const syn of SYNONYMS[t] ?? []) if (words.has(syn)) score += 1;
    }
    if (score >= 2 && (!best || score > best.score)) best = { id: u.id, score };
  }
  return best?.id;
}

/* ------------------------------------------------------------------------ */
/* Normalisation                                                             */
/* ------------------------------------------------------------------------ */

function hostLabel(url: string): string {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    if (h === "linkedin.com") return "LinkedIn";
    return h;
  } catch {
    return "Source";
  }
}

function clean(s: string | null | undefined, max: number): string {
  const t = (s ?? "")
    .replace(/[#*_`>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** "suresh-kumar-cto" from a LinkedIn post address, as "Suresh Kumar". */
export function linkedinAuthor(url: string): string | null {
  const m = /linkedin\.com\/posts\/([a-z0-9-]+?)(?:-[a-z]{2,4})?_/i.exec(url);
  if (!m) return null;
  return m[1]
    .split("-")
    .filter((w) => w.length > 1 && !/\d/.test(w))
    .slice(0, 3)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

/** A posting title as a role: "(USA) Staff, Machine Learning Engineer" → "Staff Machine Learning Engineer". */
export function roleTitle(title: string, company = ""): string {
  const at = company ? new RegExp(`\\s+(?:at|@|-)\\s+${company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*$`, "i") : null;
  return clean(
    (at ? title.replace(at, "") : title)
      .replace(/\s+at\s+[A-Z][\w&.' -]{1,40}$/, "")
      .replace(/\(.*?\)/g, " ")
      .replace(/\s[|–—-]\s.*$/, "")
      .replace(/,/g, " "),
    70,
  );
}

/** "Suresh Kumar on LinkedIn: AI agents are moving from answering questions…" */
function leaderTitle(author: string, title: string, text: string): string {
  const body = (title || text)
    .replace(/\s*\|\s*LinkedIn\s*$/i, "")
    .replace(/^.{0,60}? on LinkedIn:\s*/i, "")
    .replace(new RegExp(`\\s*${(author || "\u0000").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i"), "");
  return `${author || "A leader"} on LinkedIn: ${clean(body, 100)}`;
}

function isJobPosting(hit: WebHit): boolean {
  return /(careers?|jobs?|greenhouse\.io|lever\.co|workday|myworkdayjobs|smartrecruiters|ashbyhq)/i.test(hit.url);
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
}

export interface NormalizeInput {
  account: IntelAccount;
  lane: SignalLane;
  hits: WebHit[];
  now: number;
}

/**
 * Web hits for one lane → signals. Off-topic and stale hits are dropped; job
 * postings collapse into one hiring signal per account (with every posting as
 * a source); news and posts become one signal each.
 */
export function normalizeHits({ account, lane, hits, now }: NormalizeInput): Signal[] {
  const seen = new Set<string>();
  const fresh = hits.filter((h) => {
    if (!h.url || seen.has(h.url)) return false;
    seen.add(h.url);
    if (!mentionsCompany(h, account)) return false;
    const age = ageInDays(h.publishedDate, now);
    // Job pages are often undated; every other kind of hit needs a date to be trusted as fresh.
    if (age === null) return lane === "hiring" && isJobPosting(h);
    return age <= MAX_AGE_DAYS;
  });

  if (lane === "hiring") return hiringSignal(account, fresh, now);

  const out: Signal[] = [];
  for (const h of fresh) {
    const title = clean(h.title, 140);
    const text = clean(h.text, 320);
    // Job postings found by the news lane belong to the hiring signal, not here.
    if (isJobPosting(h)) continue;
    // Leaders: posts and articles only, not profile or company pages.
    if (lane === "leaders" && !/linkedin\.com\/(?:posts|pulse)\//.test(h.url)) continue;
    const c = classify(`${title} ${text}`, lane);
    if (!c) continue;
    const age = ageInDays(h.publishedDate, now) ?? 0;
    const author = lane === "leaders" ? (linkedinAuthor(h.url) ?? clean(h.author, 40)) : "";
    out.push({
      id: `${account.id}.live.${lane}.${slug(h.url.replace(/^https?:\/\//, ""))}`,
      accountId: account.id,
      businessUnitId: matchUnit(`${title} ${text}`, account.units, account.name),
      type: c.type,
      strength: strengthOf(c.weight, age),
      sentiment: c.sentiment,
      lane,
      title: lane === "leaders" ? leaderTitle(author, title, text) : title || hostLabel(h.url),
      description: text || title,
      date: (h.publishedDate ?? new Date(now).toISOString()).slice(0, 10),
      evidenceType: "live",
      sourceUrl: h.url,
      sourceLabel: hostLabel(h.url),
      sources: [{ url: h.url, label: hostLabel(h.url) }],
    });
  }
  return out;
}

function hiringSignal(account: IntelAccount, hits: WebHit[], now: number): Signal[] {
  const postings = hits.filter(isJobPosting);
  if (postings.length === 0) return [];
  const roles = [...new Set(postings.map((h) => roleTitle(h.title ?? "", account.name)).filter(Boolean))];
  const n = postings.length;
  const newest = postings.map((h) => ageInDays(h.publishedDate, now)).filter((a): a is number => a !== null).sort((a, b) => a - b)[0] ?? 30;
  // Large companies always have open roles, so postings alone are at most a
  // moderate signal; the hiring lane's query already leans to the seller's field.
  const weight = n >= 6 ? 0.6 : n >= 3 ? 0.5 : 0.35;
  const shown = roles.slice(0, 3).join(" · ");
  return [
    {
      id: `${account.id}.live.hiring`,
      accountId: account.id,
      businessUnitId: matchUnit(roles.join(" "), account.units, account.name),
      type: "hiring-surge",
      strength: strengthOf(weight, newest),
      sentiment: "positive",
      lane: "hiring",
      title: `${n} open role${n === 1 ? "" : "s"} posted${roles.length ? `: ${roles[0]}` : ""}`,
      description: `Recent postings${shown ? ` include ${shown}` : ""}. New roles signal budget and a team that will need tools.`,
      date: new Date(now - newest * DAY).toISOString().slice(0, 10),
      evidenceType: "live",
      sourceUrl: postings[0].url,
      sourceLabel: `${hostLabel(postings[0].url)}${n > 1 ? ` +${n - 1}` : ""}`,
      sources: postings.slice(0, 8).map((h) => ({ url: h.url, label: roleTitle(h.title ?? "", account.name) || hostLabel(h.url) })),
    },
  ];
}

const STRENGTH_RANK: Record<SignalStrength, number> = { strong: 3, moderate: 2, weak: 1 };

/**
 * One list per account: near-duplicate headlines merged (the same story on
 * three wires), strongest and newest first, capped so the panel stays readable.
 */
export function rankSignals(signals: Signal[], max = 6): Signal[] {
  const byKey = new Map<string, Signal>();
  for (const s of signals) {
    const key = s.lane === "hiring" ? "hiring" : tokens(s.title).slice(0, 6).sort().join(" ");
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, s);
      continue;
    }
    const keep = STRENGTH_RANK[s.strength] > STRENGTH_RANK[prev.strength] ? s : prev;
    const other = keep === s ? prev : s;
    byKey.set(key, { ...keep, sources: [...(keep.sources ?? []), ...(other.sources ?? [])].slice(0, 8) });
  }
  return [...byKey.values()]
    .sort((a, b) => STRENGTH_RANK[b.strength] - STRENGTH_RANK[a.strength] || b.date.localeCompare(a.date))
    .slice(0, max);
}

/** A signal hurts the seller's chances (layoffs, a sponsor leaving, a miss). */
export function isHeadwind(s: Signal): boolean {
  return s.sentiment === "negative";
}
