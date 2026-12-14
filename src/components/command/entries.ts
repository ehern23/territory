import type { AccountView } from "@/store/selectors";
import { matchesFilter, summarize } from "@/store/selectors";
import { formatMoney, formatDeal } from "@/domain/commercial";
import { needsAttention, type HealthBand } from "@/domain/health";
import { MATURITY_LABEL, maturityRank } from "@/domain/opportunity";
import { queryTokens, rank, tokens, type Searchable } from "./match";

/**
 * Everything the command bar can find in the territory, and the questions it
 * can answer. All of it is worked out from the same account views the panels
 * read, so the bar never says anything the panels don't.
 */

export type EntryKind = "account" | "person" | "deal" | "action" | "question";

export interface Entry extends Searchable {
  id: string;
  kind: EntryKind;
  detail?: string;
  /** On the right: money, a key, a runtime. */
  meta?: string;
  /** The tree it is about. It steps forward while the entry is picked out. */
  accountId?: string;
  accountName?: string;
  band?: HealthBand;
  /** What choosing it opens, for people and deals. */
  targetId?: string;
  /** Actions: what choosing it does. */
  run?: () => void;
}

export interface Group {
  id: string;
  label: string;
  /** A question's answer in a sentence. */
  line?: string;
  entries: Entry[];
}

const SYNTHETIC = /\.[pl]\d+$/;

/** What a job is also called: a Chief Information Security Officer is a CISO, a VP a vice president. */
export function alsoCalled(title: string): string {
  const role = title.split(",")[0];
  const out: string[] = [];
  const chief = /^chief (.+) officer/i.exec(role);
  if (chief) {
    const middle = chief[1].split(/[^a-z]+/i).filter((w) => w && !/^and$/i.test(w));
    out.push(`c${middle.map((w) => w[0]).join("")}o`, ...middle.map((w) => `c${w[0]}o`), "head executive exec");
  }
  if (/\bS?VP\b/.test(role)) out.push("vice president executive exec");
  return out.join(" ").toLowerCase();
}

const days = (n: number) => (n <= 0 ? "Spoken to today" : n === 1 ? "1 day without a touch" : `${n} days without a touch`);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function accountEntry(v: AccountView, over: Partial<Entry> = {}): Entry {
  return {
    id: `account:${v.account.id}`,
    kind: "account",
    title: v.account.name,
    detail: v.next.title,
    meta: v.pipeline.open > 0 ? formatDeal(v.pipeline.open) : undefined,
    words: `${v.account.sector} ${v.account.ticker ?? ""} account company`,
    weight: 3,
    accountId: v.account.id,
    accountName: v.account.name,
    band: v.health.band,
    ...over,
  };
}

/** Deals that have formed. A seed is only a hunch, and the pipeline doesn't count it either. */
function dealsOf(v: AccountView) {
  return v.opportunities
    .filter((o) => o.maturity && o.maturity !== "seed")
    .map((o) => {
      const value = v.commercial.dealValues[o.opportunity.id] ?? 0;
      const entry: Entry = {
        id: `deal:${o.opportunity.id}`,
        kind: "deal",
        title: o.opportunity.name,
        detail: `${v.account.name} · ${MATURITY_LABEL[o.maturity!]}`,
        meta: value > 0 ? formatDeal(value) : undefined,
        words: `${v.account.name} ${o.opportunity.stage} deal deals opportunity pipeline`,
        weight: 0.5,
        accountId: v.account.id,
        accountName: v.account.name,
        band: v.health.band,
        targetId: o.opportunity.id,
      };
      return { entry, value, rank: maturityRank(o.maturity!) };
    });
}

/** Every account, deal and named person. */
export function territoryEntries(views: AccountView[]): Entry[] {
  return views.flatMap((v) => [
    accountEntry(v),
    ...dealsOf(v).map((d) => d.entry),
    ...v.units
      .flatMap((u) => u.prospects)
      .filter((p) => !p.latent && p.relationshipStatus !== "disqualified")
      .map(
        (p): Entry => ({
          id: `person:${p.id}`,
          kind: "person",
          title: p.name,
          detail: `${p.title} · ${v.account.name}`,
          words: `${p.title} ${alsoCalled(p.title)} ${p.persona} ${v.account.name} person people contact contacts`,
          // Written-up people before the rest of the org chart, and deciders before everyone else.
          weight: (SYNTHETIC.test(p.id) ? 0 : 1) + p.influence * 0.1,
          accountId: v.account.id,
          accountName: v.account.name,
          band: v.health.band,
          targetId: p.id,
        }),
      ),
  ]);
}

interface Question extends Searchable {
  id: string;
  /** Null when there is nothing to say, and the question shouldn't be offered. */
  answer: (views: AccountView[]) => { line: string; entries: Entry[] } | null;
}

const MOST = 5;

export const QUESTIONS: Question[] = [
  {
    id: "needs",
    title: "Who needs me today?",
    words: "need attention focus first next now priority priorities prioritize risk cooling urgent help call start",
    answer: (views) => {
      const need = views.filter((v) => needsAttention(v.health));
      if (!need.length) return { line: "Nobody. Every account is green.", entries: [] };
      const order = summarize(need).priorities;
      const entries = order.map((p) => {
        const v = need.find((x) => x.account.id === p.accountId)!;
        return accountEntry(v, { detail: p.title, meta: formatMoney(p.atStake) });
      });
      return { line: `${plural(need.length, "account is", "accounts are")} cooling. Most urgent first.`, entries };
    },
  },
  {
    id: "quiet",
    title: "Who has gone quiet?",
    words: "silent cold stale forgotten neglected untouched longest last touch days ghosted contact",
    answer: (views) => {
      const quiet = views.filter((v) => v.daysSince >= 14).sort((a, b) => b.daysSince - a.daysSince);
      if (!quiet.length) return { line: "Nobody. You have spoken to everyone in the last two weeks.", entries: [] };
      return {
        line: `${plural(quiet.length, "account has", "accounts have")} gone two weeks or more without a touch.`,
        entries: quiet.slice(0, MOST).map((v) => accountEntry(v, { detail: days(v.daysSince) })),
      };
    },
  },
  {
    id: "biggest",
    title: "What are my biggest deals?",
    words: "big large largest top best deal pipeline money value worth dollars opportunities",
    answer: (views) => {
      const deals = views.flatMap(dealsOf).sort((a, b) => b.value - a.value);
      if (!deals.length) return null;
      return {
        line: `${formatMoney(deals.reduce((n, d) => n + d.value, 0))} is open across ${plural(deals.length, "deal", "deals")}.`,
        entries: deals.slice(0, MOST).map((d) => d.entry),
      };
    },
  },
  {
    id: "closest",
    title: "What’s closest to closing?",
    words: "close closes soon ready ripe ripest late stage commit forecast land win won sign deals",
    answer: (views) => {
      const deals = views.flatMap(dealsOf).sort((a, b) => b.rank - a.rank || b.value - a.value);
      if (!deals.length) return null;
      const ripe = deals.filter((d) => d.entry.detail!.endsWith(MATURITY_LABEL.ripe)).length;
      return {
        line: ripe ? `${plural(ripe, "deal is", "deals are")} ripe.` : "Nothing is ripe yet. These are the furthest along.",
        entries: deals.slice(0, MOST).map((d) => d.entry),
      };
    },
  },
  {
    id: "growth",
    title: "Where is there new growth?",
    words: "growing news fresh signals intent funding hiring buying",
    answer: (views) => {
      const fresh = views.filter((v) => matchesFilter(v, "growth")).sort((a, b) => b.cues.flush - a.cues.flush);
      if (!fresh.length) return null;
      return {
        line: `${plural(fresh.length, "account shows", "accounts show")} fresh buying signals.`,
        entries: fresh.slice(0, MOST).map((v) => accountEntry(v)),
      };
    },
  },
];

/** The question being asked, if it is one. */
export function askedOf(query: string): Question | null {
  if (!queryTokens(query).length) return null;
  const exact = tokens(query).join(" ");
  const same = QUESTIONS.find((q) => tokens(q.title).join(" ").startsWith(exact) && exact.includes(" "));
  return same ?? rank(query, QUESTIONS).find(() => true)?.entry ?? null;
}

const questionEntry = (q: Question): Entry => ({ id: `question:${q.id}`, kind: "question", title: q.title });

const LIMIT: Record<Exclude<EntryKind, "question">, number> = { account: 4, person: 4, deal: 4, action: 4 };
const HEADING: Record<Exclude<EntryKind, "question">, string> = { account: "Accounts", person: "People", deal: "Deals", action: "Do" };

/**
 * What to show for a query. `lit` names the trees a question is about, so the
 * forest can answer along with the list.
 */
export function respond(query: string, views: AccountView[], found: Entry[], actions: Entry[], suggested: Entry[]): { groups: Group[]; lit: string[] | null } {
  if (!query.trim()) {
    const [first, ...others] = QUESTIONS;
    const needs = first.answer(views);
    const groups: Group[] = [];
    if (needs?.entries.length) groups.push({ id: "needs", label: "Needs you today", entries: needs.entries.slice(0, 3) });
    groups.push({ id: "ask", label: "Ask", entries: others.filter((q) => q.answer(views)).slice(0, 3).map(questionEntry) });
    if (suggested.length) groups.push({ id: "do", label: "Do", entries: suggested });
    return { groups, lit: null };
  }

  const groups: Group[] = [];
  let lit: string[] | null = null;

  const asked = askedOf(query);
  // A question that was understood needs no guesses at spelling alongside it.
  const ranked = rank(query, [...found, ...actions], Boolean(asked && rank(query, [asked], true).length));
  const top = ranked[0]?.score ?? 0;
  // A name always wins over a question that happens to share a word with it.
  const askedScore = asked ? Math.max(rank(query, [asked])[0]?.score ?? 0, tokens(asked.title).join(" ").startsWith(tokens(query).join(" ")) ? 12 : 0) : 0;
  const answer = asked && askedScore >= Math.min(top, 11) * 0.6 ? asked.answer(views) : null;
  const answers = new Set<string>();
  if (asked && answer) {
    for (const e of answer.entries) answers.add(e.id);
    groups.push({ id: "answer", label: asked.title, line: answer.line, entries: answer.entries });
  }

  const byKind = new Map<EntryKind, { entries: Entry[]; best: number }>();
  for (const { entry, score } of ranked) {
    if (answers.has(entry.id) || entry.kind === "question") continue;
    // An action that only shares a few letters with a name is noise.
    if (entry.kind === "action" && score < top * 0.6) continue;
    const g = byKind.get(entry.kind) ?? { entries: [], best: score };
    if (g.entries.length < LIMIT[entry.kind]) g.entries.push(entry);
    byKind.set(entry.kind, g);
  }
  const rest = [...byKind].sort((a, b) => b[1].best - a[1].best).map(([kind, g]) => ({ id: kind, label: HEADING[kind as keyof typeof HEADING], entries: g.entries }));
  groups.push(...rest);
  // The answer leads unless something was named outright.
  if (asked && answer && rest.length && top > askedScore) groups.push(groups.shift()!);
  if (groups[0]?.id === "answer" && answer?.entries.length) lit = [...new Set(answer.entries.map((e) => e.accountId!))];
  return { groups, lit };
}
