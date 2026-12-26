import type { Account, BusinessUnit, Opportunity, Prospect, Signal } from "./types";
import type { AccountCommercial } from "./commercial";
import { formatMoney } from "./commercial";
import { computeHealth } from "./health";
import { evaluateOpportunity } from "./opportunity";
import { asContact, followUpDraft, given, helloDraft, inVoice, liveThread, meetingDraft, newsDraft, pick, warmth, type Contact, type Draft } from "./letter";
import { createRng, hashString } from "@/lib/random";
import { DEFAULT_RULES, mostOf, openingFor, type Rules } from "./rules";

/**
 * The seller's day, as a short run of decisions that are already made: who,
 * why, and the letter written. The seller only says yes or not today.
 *
 * Worked out from the territory as it stands, so answering one changes what
 * comes next. Pure, and the same for the same day: which account has news is
 * drawn from the date, so it can't be guessed the night before.
 */

export type ChoreKind = "follow-up" | "meeting" | "hello" | "news";

export interface Chore {
  id: string;
  kind: ChoreKind;
  accountId: string;
  accountName: string;
  contact: Contact;
  /** What the falcon says as it lands. */
  line: string;
  sub: string;
  /** What it says once the letter is delivered. */
  done: { line: string; sub: string };
  draft: Draft;
  /** Frozen on approval. A demo request can never become real mail. */
  approvedAddress?: string | null;
  reasons: string[];
  /** News: the quiet branch it wakes, and where it was read (live signals only). */
  wakes?: string;
  source?: { url: string; label: string };
  /** Days since the last word, and which follow-up wording it uses: what the outcome is compared by. */
  days: number;
  opening?: number;
  /** Its entry in the learning log, once answered. */
  logged?: string;
}

export interface DayInput {
  sellerId: string;
  /** YYYY-MM-DD, the seller's own calendar day. */
  date: string;
  accounts: Account[];
  commercial: Record<string, AccountCommercial>;
  prospectsById: Record<string, Prospect>;
  businessUnitsById: Record<string, BusinessUnit>;
  daysSince: Record<string, number>;
  signals: Signal[];
  /** What the web said today, when live intelligence is connected. */
  live: Record<string, Signal[]>;
  /** What the seller has let it learn; the built-in rules when absent. */
  rules?: Rules;
}

const DAY_MS = 86_400_000;
const MOST = 6;

export function planDay(input: DayInput, answered: ReadonlySet<string> = new Set()): Chore[] {
  const rules = input.rules ?? DEFAULT_RULES;
  const seed = `${input.sellerId}:${input.date}`;
  const voiced = (draft: Draft): Draft => inVoice(draft, rules);
  const rows = input.accounts.map((account) => {
    const people = account.businessUnits.flatMap((bu) => input.businessUnitsById[bu.id]?.teams ?? bu.teams).flatMap((t) => t.prospects).map((p) => input.prospectsById[p.id] ?? p);
    const c = input.commercial[account.id];
    const days = input.daysSince[account.id] ?? 14;
    const deals = account.opportunities
      .map((o) => ({ o, state: evaluateOpportunity(o, input.prospectsById), value: c?.dealValues[o.id] ?? 0 }))
      .filter((d) => d.state.maturity)
      .sort((a, b) => b.value - a.value);
    const health = computeHealth({
      prospects: people.filter((p) => !p.latent),
      opportunities: deals.map((d) => d.state),
      daysSinceActivity: days,
      signals: input.signals.filter((s) => s.accountId === account.id),
    });
    const stake = (deals[0]?.value ?? 0) + (c?.potentialArr ?? 0) * 0.25;
    return { account, people: people.filter((p) => !p.latent), c, days, deals, health, thread: liveThread(people), urgency: (1 - health.score / 100) * stake };
  });
  type Row = (typeof rows)[number];
  const about = (r: Row, deal: Opportunity | undefined) => ({ accountName: r.account.name, dealName: deal?.name ?? r.c?.motion ?? "where we left off", days: r.days });
  const worth = (r: Row) => (r.deals[0] && r.deals[0].value > 0 ? `${formatMoney(r.deals[0].value)} is open here.` : `${formatMoney(r.c?.potentialArr ?? 0)} of potential here.`);
  const taken = new Set<string>();
  const open = (id: string) => !answered.has(id);

  const news = newsChore(input, rows, open);
  if (news) taken.add(news.accountId);

  const followUps: Chore[] = rows
    .filter((r) => r.thread && r.days >= rules.followUpAfter && !taken.has(r.account.id) && open(`follow-up:${r.account.id}`))
    .sort((a, b) => b.urgency - a.urgency)
    .slice(0, mostOf(rules, "follow-up", seed))
    .map((r, i) => {
      taken.add(r.account.id);
      const who = asContact(r.thread!);
      const opening = openingFor(rules, seed, i);
      return {
        id: `follow-up:${r.account.id}`,
        kind: "follow-up",
        accountId: r.account.id,
        accountName: r.account.name,
        contact: who,
        line: r.days >= 18 ? `${r.account.name} has gone quiet.` : `${who.first} is due a note.`,
        sub: r.days >= 18 ? `${who.first} last heard from you ${r.days} days ago.` : `It has been ${r.days} days. ${r.account.name} is still green, so keep it that way.`,
        done: { line: r.days >= 18 ? `${r.account.name} is coming back.` : `${r.account.name} stays green.`, sub: `${who.first} has your note.` },
        draft: voiced(followUpDraft(about(r, r.deals[0]?.o), opening, rules.short)),
        reasons: [`${r.days} days without a word. ${who.first} was the last person you spoke to.`, worth(r), ...(opening === rules.opening ? ["This is the wording you agreed to lean on."] : [])],
        days: r.days,
        opening,
      };
    });

  const meetings: Chore[] = rows
    .filter((r) => r.thread && r.thread.relationshipStatus === "engaged" && r.deals.length > 0 && !taken.has(r.account.id) && open(`meeting:${r.thread.id}`))
    .sort((a, b) => b.deals[0].value - a.deals[0].value)
    .slice(0, mostOf(rules, "meeting", seed))
    .map((r) => {
      taken.add(r.account.id);
      const who = asContact(r.thread!);
      return {
        id: `meeting:${who.id}`,
        kind: "meeting",
        accountId: r.account.id,
        accountName: r.account.name,
        contact: who,
        line: `${who.first} keeps writing back.`,
        sub: `It’s time to ask ${r.account.name} for a meeting.`,
        done: { line: `Meeting requested with ${who.first}.`, sub: "Mark it booked when they confirm." },
        draft: voiced(meetingDraft(about(r, r.deals[0].o), rules.short)),
        reasons: [`${who.first} is the warmest person you have at ${r.account.name}.`, worth(r)],
        days: r.days,
      };
    });

  const hellos: Chore[] = rows
    .filter((r) => r.deals.length > 0 && !taken.has(r.account.id))
    .flatMap((r) => {
      const deal = r.deals[0];
      const next = pick(
        deal.o.stakeholderIds.map((id) => input.prospectsById[id]).filter((p): p is Prospect => Boolean(p) && !p.latent && warmth(p) === 0 && p.relationshipStatus !== "disqualified"),
        (a, b) => b.influence - a.influence,
      );
      return next && open(`hello:${next.id}`) ? [{ r, deal, next }] : [];
    })
    .sort((a, b) => b.deal.value - a.deal.value)
    .slice(0, mostOf(rules, "hello", seed))
    .map(({ r, deal, next }) => {
      const who = asContact(next);
      const through = r.thread && r.thread.id !== next.id ? r.thread.name : null;
      return {
        id: `hello:${who.id}`,
        kind: "hello",
        accountId: r.account.id,
        accountName: r.account.name,
        contact: who,
        line: `${who.first} has a say, and nobody has called.`,
        sub: `${who.title} at ${r.account.name}.`,
        done: { line: `${who.first} knows your name now.`, sub: `One more person on the ${formatMoney(deal.value)} deal.` },
        draft: voiced(helloDraft(about(r, deal.o), through, rules.short)),
        reasons: [`${who.first} is part of “${deal.o.name}”, and has not heard from you yet.`, worth(r)],
        days: r.days,
      };
    });

  // The news first, then by turns, so no two decisions in a row feel the same.
  const rest: Chore[] = [];
  const others = [...meetings, ...hellos];
  while (followUps.length || others.length) {
    const a = followUps.shift();
    if (a) rest.push(a);
    const b = others.shift();
    if (b) rest.push(b);
  }
  return [...(news ? [news] : []), ...rest].slice(0, MOST);
}

/**
 * Something happened overnight at one of the accounts. Live news when there
 * is any; otherwise, most mornings, the territory's own.
 */
function newsChore(
  input: DayInput,
  rows: { account: Account; people: Prospect[]; thread: Prospect | undefined; c: AccountCommercial | undefined; days: number; deals: { o: Opportunity; value: number }[] }[],
  open: (id: string) => boolean,
): Chore | null {
  const rng = createRng(hashString(`${input.sellerId}:${input.date}`));
  const draw = rng.next();
  const which = rng.next();
  const now = Date.parse(`${input.date}T12:00:00Z`);

  const live = rows.flatMap((r) =>
    (input.live[r.account.id] ?? [])
      .filter((s) => s.sentiment !== "negative" && Math.abs(now - Date.parse(s.date)) < 21 * DAY_MS)
      .slice(0, 1)
      .flatMap((signal) => {
        const inUnit = signal.businessUnitId ? r.people.filter((p) => p.businessUnitId === signal.businessUnitId) : [];
        const who = liveThread(inUnit) ?? r.thread ?? pick(r.people, (a, b) => b.influence - a.influence);
        return who && open(`news:${signal.id}`) ? [{ r, signal, who, wakes: undefined as string | undefined }] : [];
      }),
  );
  const quiet = rows.flatMap((r) =>
    r.account.businessUnits.flatMap((seed) => {
      const unit = input.businessUnitsById[seed.id] ?? seed;
      if (unit.status !== "dormant" || !unit.reactivation || !open(`news:${unit.id}`)) return [];
      const who = pick(
        unit.teams.flatMap((t) => t.prospects),
        (a, b) => b.influence - a.influence,
      );
      const signal: Signal = { id: unit.id, accountId: r.account.id, businessUnitId: unit.id, date: input.date, ...unit.reactivation.signal };
      return who ? [{ r, signal, who, wakes: unit.id as string | undefined }] : [];
    }),
  );
  const pool = live.length ? live : draw < 0.75 ? quiet : [];
  const found = pool[Math.floor(which * pool.length)];
  if (!found) return null;
  const { r, signal, who, wakes } = found;
  const contact = asContact(who);
  const unitName = input.businessUnitsById[contact.unitId]?.name;
  return {
    id: `news:${signal.id}`,
    kind: "news",
    accountId: r.account.id,
    accountName: r.account.name,
    contact,
    line: `${r.account.name} has news.`,
    sub: wakes && unitName ? `Something is moving in ${unitName}, where you have never called.` : signal.title,
    done: { line: "You were early.", sub: `${contact.first} heard from you ${wakes && unitName ? `the day ${unitName} woke up` : "while it was still news"}.` },
    draft: inVoice(newsDraft({ accountName: r.account.name, title: signal.title, source: signal.sources?.[0]?.label, unitName, short: input.rules?.short }), input.rules ?? DEFAULT_RULES),
    reasons: [...(wakes ? [signal.title.replace(/[.\s]*$/, ".")] : []), signal.description, `${contact.first} is the right person to ask about it.`].filter(Boolean),
    wakes,
    source: signal.sources?.[0],
    days: r.days,
  };
}

const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six"];

/** The line under "Good morning": the most interesting thing waiting, never the whole list. */
export function teaser(chores: Chore[]): string | null {
  const first = chores[0];
  if (!first) return null;
  if (first.kind === "news") return `${first.accountName} has news.`;
  return chores.length > 1 ? `${COUNT[chores.length] ?? chores.length} letters are written and waiting.` : `One letter is written and waiting, for ${given(first.contact.name)}.`;
}

/** Yeses of one kind before the falcon offers to take it over. */
export const TRUST_AFTER = 3;

export const KIND_PLURAL: Record<ChoreKind, string> = {
  "follow-up": "follow-ups",
  meeting: "meeting requests",
  hello: "introductions",
  news: "notes about the news",
};
