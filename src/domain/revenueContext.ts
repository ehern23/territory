/**
 * Context from the seller's own revenue tools: the CRM (Salesforce, HubSpot)
 * and the call recorder (Gong). The open web says what an account is doing;
 * these say what the seller has actually done with it: the real last touch,
 * the contacts already in the CRM, open opportunities and recent calls.
 *
 * Two ways in, one model:
 * - a report exported as CSV (works with any CRM or recorder, no admin setup);
 * - a direct Salesforce sync (OAuth), whose query results map through
 *   `fromSalesforce` into the same rows.
 */

export type ContextSource = "salesforce" | "hubspot" | "gong" | "csv";
export type RowKind = "accounts" | "contacts" | "opportunities" | "calls";

export interface ContextContact {
  name: string;
  title?: string;
  email?: string;
  lastActivity?: string;
}
export interface ContextOpportunity {
  name: string;
  amount?: number;
  stage?: string;
  closeDate?: string;
}
export interface ContextCall {
  title: string;
  date: string;
  participants?: string;
  url?: string;
}

export interface AccountContext {
  /** The most recent touch any source knows of (ISO date). */
  lastTouch?: string;
  owner?: string;
  contacts: ContextContact[];
  opportunities: ContextOpportunity[];
  calls: ContextCall[];
  /** Which tools contributed. */
  sources: ContextSource[];
}

export interface ImportResult {
  kind: RowKind;
  /** Territory account id → context from this import. */
  matched: Record<string, AccountContext>;
  /** Account names in the file with no account in the territory. */
  unmatched: string[];
  rows: number;
}

/* ------------------------------------------------------------------------ */
/* CSV                                                                       */
/* ------------------------------------------------------------------------ */

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

type Field =
  | "account"
  | "contactName"
  | "firstName"
  | "lastName"
  | "title"
  | "email"
  | "oppName"
  | "amount"
  | "stage"
  | "closeDate"
  | "lastActivity"
  | "owner"
  | "callTitle"
  | "callDate"
  | "participants"
  | "url";

/** Header names as Salesforce, HubSpot and Gong exports write them (lower-cased, punctuation dropped). */
const HEADERS: Record<Field, string[]> = {
  account: ["account name", "account", "company", "company name", "associated company", "organization", "account names"],
  contactName: ["full name", "contact name", "contact", "name"],
  firstName: ["first name"],
  lastName: ["last name"],
  title: ["title", "job title", "contact title"],
  email: ["email", "email address"],
  oppName: ["opportunity name", "deal name", "opportunity"],
  amount: ["amount", "deal amount", "amount converted", "total contract value", "arr"],
  stage: ["stage", "deal stage", "opportunity stage"],
  closeDate: ["close date", "expected close date"],
  lastActivity: ["last activity", "last activity date", "last contacted", "last engagement date", "last touch"],
  owner: ["account owner", "owner", "opportunity owner", "deal owner", "contact owner"],
  callTitle: ["call title", "call name", "meeting title"],
  callDate: ["call date", "started", "date", "call start time", "meeting date"],
  participants: ["participants", "external participants", "attendees"],
  url: ["call url", "url", "link", "gong url"],
};

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export function mapColumns(headers: string[]): Partial<Record<Field, number>> {
  const idx: Partial<Record<Field, number>> = {};
  const hs = headers.map(norm);
  // Specific names first, so "Account Name" isn't taken as a person's "name".
  const order: Field[] = ["account", "oppName", "callTitle", "callDate", "firstName", "lastName", "contactName", "title", "email", "amount", "stage", "closeDate", "lastActivity", "owner", "participants", "url"];
  const used = new Set<number>();
  for (const f of order) {
    for (const want of HEADERS[f]) {
      const i = hs.findIndex((h, j) => !used.has(j) && h === want);
      if (i >= 0) {
        idx[f] = i;
        used.add(i);
        break;
      }
    }
  }
  return idx;
}

export function detectKind(cols: Partial<Record<Field, number>>): RowKind | null {
  if (cols.account === undefined) return null;
  if (cols.oppName !== undefined) return "opportunities";
  if (cols.callTitle !== undefined || (cols.callDate !== undefined && cols.participants !== undefined)) return "calls";
  if (cols.contactName !== undefined || cols.firstName !== undefined) return "contacts";
  return "accounts";
}

/* ------------------------------------------------------------------------ */
/* Matching and values                                                       */
/* ------------------------------------------------------------------------ */

const compact = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/\b(inc|incorporated|corp|corporation|co|company|llc|ltd|plc|sa|ag|group|holdings|the)\b\.?/g, "")
    .replace(/[^a-z0-9]/g, "");

/** The territory account a CRM account name refers to ("JPMorgan Chase & Co." → JPMorganChase). */
export function matchAccount(name: string, accounts: { id: string; name: string }[]): string | undefined {
  const n = compact(name);
  if (n.length < 2) return undefined;
  const exact = accounts.find((a) => compact(a.name) === n);
  if (exact) return exact.id;
  const near = accounts.filter((a) => {
    const k = compact(a.name);
    return k.length >= 4 && n.length >= 4 && (n.startsWith(k) || k.startsWith(n));
  });
  return near.length === 1 ? near[0].id : undefined;
}

/** "$1,250,000", "1.2M", "250k" → 1250000 etc. */
export function parseAmount(v: string | undefined): number | undefined {
  if (!v) return undefined;
  const m = /(-?[\d.,]+)\s*([kmb])?/i.exec(v.replace(/[$€£\s]/g, ""));
  if (!m) return undefined;
  const n = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(n)) return undefined;
  const mult = { k: 1e3, m: 1e6, b: 1e9 }[(m[2] ?? "").toLowerCase() as "k" | "m" | "b"] ?? 1;
  return Math.round(n * mult);
}

/** Dates as exports write them (ISO, 12/3/2026, 3 Dec 2026, with or without a time) → YYYY-MM-DD. */
export function parseDate(v: string | undefined): string | undefined {
  if (!v) return undefined;
  const s = v.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(s);
  if (us) {
    const y = us[3].length === 2 ? `20${us[3]}` : us[3];
    return `${y}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  }
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : undefined;
}

const later = (a?: string, b?: string) => (!a ? b : !b ? a : a > b ? a : b);

function empty(source: ContextSource): AccountContext {
  return { contacts: [], opportunities: [], calls: [], sources: [source] };
}

/* ------------------------------------------------------------------------ */
/* Import                                                                    */
/* ------------------------------------------------------------------------ */

export function importCsv(text: string, accounts: { id: string; name: string }[], source: ContextSource = "csv"): ImportResult | { error: string } {
  const rows = parseCsv(text);
  if (rows.length < 2) return { error: "The file has no rows." };
  const cols = mapColumns(rows[0]);
  const kind = detectKind(cols);
  if (!kind) return { error: "No account or company column found. Export a report that includes the account name." };
  const records = rows.slice(1).map((r) => {
    const get = (f: Field) => (cols[f] !== undefined ? (r[cols[f]!] ?? "").trim() : "");
    const name = get("contactName") || [get("firstName"), get("lastName")].filter(Boolean).join(" ");
    return {
      account: get("account"),
      name,
      title: get("title"),
      email: get("email"),
      oppName: get("oppName"),
      amount: get("amount"),
      stage: get("stage"),
      closeDate: get("closeDate"),
      lastActivity: get("lastActivity"),
      owner: get("owner"),
      callTitle: get("callTitle"),
      callDate: get("callDate"),
      participants: get("participants"),
      url: get("url"),
    };
  });
  return importRecords(kind, records, accounts, source);
}

export interface FlatRecord {
  account: string;
  name?: string;
  title?: string;
  email?: string;
  oppName?: string;
  amount?: string | number;
  stage?: string;
  closeDate?: string;
  lastActivity?: string;
  owner?: string;
  callTitle?: string;
  callDate?: string;
  participants?: string;
  url?: string;
}

export function importRecords(kind: RowKind, records: FlatRecord[], accounts: { id: string; name: string }[], source: ContextSource): ImportResult {
  const matched: Record<string, AccountContext> = {};
  const unmatched = new Set<string>();
  for (const r of records) {
    if (!r.account) continue;
    const id = matchAccount(r.account, accounts);
    if (!id) {
      unmatched.add(r.account);
      continue;
    }
    const c = (matched[id] ??= empty(source));
    const touched = parseDate(r.lastActivity);
    c.lastTouch = later(c.lastTouch, touched);
    if (r.owner && !c.owner) c.owner = r.owner;
    if (kind === "contacts" && r.name) c.contacts.push({ name: r.name, title: r.title || undefined, email: r.email || undefined, lastActivity: touched });
    if (kind === "opportunities" && r.oppName) {
      c.opportunities.push({
        name: r.oppName,
        amount: typeof r.amount === "number" ? r.amount : parseAmount(r.amount),
        stage: r.stage || undefined,
        closeDate: parseDate(r.closeDate),
      });
    }
    if (kind === "calls") {
      const date = parseDate(r.callDate);
      if (date) {
        c.calls.push({ title: r.callTitle || "Call", date, participants: r.participants || undefined, url: r.url || undefined });
        c.lastTouch = later(c.lastTouch, date);
      }
    }
  }
  for (const c of Object.values(matched)) c.calls.sort((a, b) => b.date.localeCompare(a.date));
  return { kind, matched, unmatched: [...unmatched].slice(0, 20), rows: records.length };
}

/** Combine contexts for one account from several imports and tools. */
export function mergeContext(a: AccountContext | undefined, b: AccountContext): AccountContext {
  if (!a) return b;
  const dedupe = <T>(xs: T[], key: (x: T) => string) => [...new Map(xs.map((x) => [key(x), x])).values()];
  return {
    lastTouch: later(a.lastTouch, b.lastTouch),
    owner: a.owner ?? b.owner,
    contacts: dedupe([...a.contacts, ...b.contacts], (x) => x.name.toLowerCase()),
    opportunities: dedupe([...a.opportunities, ...b.opportunities], (x) => x.name.toLowerCase()),
    calls: dedupe([...a.calls, ...b.calls], (x) => `${x.date}|${x.title}`).sort((x, y) => y.date.localeCompare(x.date)),
    sources: [...new Set([...a.sources, ...b.sources])],
  };
}

/** Whole days between an ISO date and now. */
export function daysSinceDate(date: string, now: number): number {
  // Whole calendar days in UTC, so "three days ago" reads as 3 at any hour.
  const today = new Date(now);
  const midnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.max(0, Math.round((midnight - Date.parse(`${date}T00:00:00Z`)) / 86_400_000));
}

/* ------------------------------------------------------------------------ */
/* Salesforce                                                                */
/* ------------------------------------------------------------------------ */

/** The SOQL a direct Salesforce sync runs, for accounts whose names match the territory. */
export function salesforceQueries(names: string[]): { accounts: string; contacts: string; opportunities: string } {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/[%_]/g, "");
  const like = names
    .slice(0, 20)
    // A short prefix casts a wide net ("JPMorganChase" → JPMorgan… finds "JPMorgan Chase & Co."); matchAccount filters.
    .map((n) => n.split(/\s+/)[0].slice(0, 8))
    .filter((w) => w.length >= 2)
    .map((w) => `Name LIKE '${esc(w)}%'`)
    .join(" OR ");
  const where = like || "Id = null";
  return {
    accounts: `SELECT Id, Name, LastActivityDate, Owner.Name FROM Account WHERE ${where} LIMIT 200`,
    contacts: `SELECT Name, Title, Email, LastActivityDate, Account.Name FROM Contact WHERE Account.Id IN (SELECT Id FROM Account WHERE ${where}) ORDER BY LastActivityDate DESC NULLS LAST LIMIT 500`,
    opportunities: `SELECT Name, Amount, StageName, CloseDate, Account.Name FROM Opportunity WHERE IsClosed = false AND Account.Id IN (SELECT Id FROM Account WHERE ${where}) LIMIT 300`,
  };
}

interface SfRecord {
  Name?: string;
  Title?: string;
  Email?: string;
  LastActivityDate?: string | null;
  Owner?: { Name?: string } | null;
  Account?: { Name?: string } | null;
  Amount?: number | null;
  StageName?: string;
  CloseDate?: string;
}

/** Salesforce query results → one combined context per territory account. */
export function fromSalesforce(
  results: { accounts: SfRecord[]; contacts: SfRecord[]; opportunities: SfRecord[] },
  territory: { id: string; name: string }[],
): Record<string, AccountContext> {
  const parts = [
    importRecords(
      "accounts",
      results.accounts.map((r) => ({ account: r.Name ?? "", lastActivity: r.LastActivityDate ?? undefined, owner: r.Owner?.Name })),
      territory,
      "salesforce",
    ),
    importRecords(
      "contacts",
      results.contacts.map((r) => ({ account: r.Account?.Name ?? "", name: r.Name, title: r.Title, email: r.Email, lastActivity: r.LastActivityDate ?? undefined })),
      territory,
      "salesforce",
    ),
    importRecords(
      "opportunities",
      results.opportunities.map((r) => ({ account: r.Account?.Name ?? "", oppName: r.Name, amount: r.Amount ?? undefined, stage: r.StageName, closeDate: r.CloseDate })),
      territory,
      "salesforce",
    ),
  ];
  const out: Record<string, AccountContext> = {};
  for (const p of parts) for (const [id, c] of Object.entries(p.matched)) out[id] = mergeContext(out[id], c);
  return out;
}
