import type { Prospect } from "./types";

/**
 * The letters Territory writes for a seller: who they go to, what they say,
 * and which facts they rest on. The built-in wording here is used whenever
 * Claude is not configured, slow, or declines.
 */

export interface Contact {
  id: string;
  name: string;
  /** Given name, for a greeting. */
  first: string;
  title: string;
  unitId: string;
  /** What this person cares about (seller's hypothesis). */
  cares: string;
}

/** A phrase in the letter and the fact it rests on, so every claim can be checked. */
export interface DraftFact {
  phrase: string;
  source: string;
}

export interface Draft {
  subject: string;
  paragraphs: string[];
  facts: DraftFact[];
  /** Who wrote it: Claude just now, or the built-in wording. */
  by: "claude" | "example";
  /** How this seller opens and closes, once it has been learned from their edits. "Hi" and just their name otherwise. */
  greeting?: string;
  signoff?: string;
  /** The seller's own version, whole, once they have changed it. */
  edited?: string;
}

/** The letter as it will be read: greeting, body and sign-off, with a blank line between paragraphs. */
export function letterText(draft: Draft, first: string, from: string): string {
  const close = [draft.signoff && `${draft.signoff},`, from].filter(Boolean).join("\n");
  return draft.edited ?? [`${draft.greeting ?? "Hi"} ${first},`, ...draft.paragraphs, close].filter(Boolean).join("\n\n");
}

/** The same letter, opened and closed the way the seller does it. */
export function inVoice(draft: Draft, { greeting, signoff }: { greeting: string; signoff: string }): Draft {
  return { ...draft, ...(greeting !== "Hi" && { greeting }), ...(signoff && { signoff }) };
}

/** The seller's changes to a letter. Left blank, or put back as it was, it is the draft again. */
export function editDraft(draft: Draft, first: string, from: string, change: { subject: string; text: string }): Draft {
  const text = change.text.replace(/[ \t]+$/gm, "").trim();
  const subject = change.subject.replace(/\s+/g, " ").trim() || draft.subject;
  const { edited: _, ...plain } = draft;
  const same = !text || text === letterText(plain, first, from);
  return { ...plain, subject, ...(same ? {} : { edited: text }) };
}

const SYNTHETIC = /\.[pl]\d+$/;
export const given = (name: string) => name.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/, "").split(/\s+/)[0];

const WARMTH: Partial<Record<Prospect["relationshipStatus"], number>> = { meeting: 3, engaged: 2, contacted: 1 };
export const warmth = (p: Prospect) => WARMTH[p.relationshipStatus] ?? 0;

/** Hand-written people first, then whoever `order` prefers, then by name so the answer never wavers. */
export function pick(people: Prospect[], order: (a: Prospect, b: Prospect) => number): Prospect | undefined {
  return [...people].sort((a, b) => Number(SYNTHETIC.test(a.id)) - Number(SYNTHETIC.test(b.id)) || order(a, b) || a.name.localeCompare(b.name))[0];
}

/** The person the thread is with: whoever has actually talked to us, warmest first. */
export function liveThread(people: Prospect[]): Prospect | undefined {
  return pick(
    people.filter((p) => !p.latent && warmth(p) > 0),
    (a, b) => warmth(b) - warmth(a) || b.influence - a.influence,
  );
}

/** Archetype people carry a note about how they were generated, which is no use in a briefing. */
const cares = (p: Prospect) => (/^Generated /.test(p.hypothesis) ? "Runs this day to day. Bring specifics, not an overview." : p.hypothesis);

export const asContact = (p: Prospect): Contact => ({ id: p.id, name: p.name, first: given(p.name), title: p.title, unitId: p.businessUnitId, cares: cares(p) });

export function quietFor(days: number): string {
  if (days >= 75) return "a few months";
  if (days >= 50) return "a couple of months";
  if (days >= 38) return "more than a month";
  if (days >= 27) return "about a month";
  if (days >= 18) return "a few weeks";
  if (days >= 10) return "a couple of weeks";
  return "about a week";
}

interface About {
  accountName: string;
  dealName: string;
  days: number;
}

/**
 * Three ways to say it, so a seller with three quiet accounts doesn't read the
 * same letter three times. `brief` is the whole offer in one line, for a short
 * letter. Their results are compared, so keep the order (see rules.ts).
 */
const PICK_UP: ((accountName: string) => { body: string; ask: string; brief: string })[] = [
  (a) => ({
    body: `I won’t send another overview. I would suggest one small test with a clear result, so your team at ${a} can judge it on its own terms.`,
    ask: "Would 20 minutes next week be useful?",
    brief: "I would suggest one small test with a clear result. Would 20 minutes next week be useful?",
  }),
  () => ({
    body: "If priorities have moved, tell me and I will work around them. If they haven’t, I have a short plan that gets you to a first result without a big project.",
    ask: "Shall I send it over?",
    brief: "I have a short plan that gets you to a first result without a big project. Shall I send it over?",
  }),
  (a) => ({
    body: `I have been thinking about what would make this easy to say yes to at ${a}: one team, two weeks, and a number we agree on before we start.`,
    ask: "Is that worth a short call?",
    brief: "I have in mind one team, two weeks, and a number we agree on first. Is that worth a short call?",
  }),
];

/** Picking a conversation back up. */
export function followUpDraft({ accountName, dealName, days }: About, voice = 0, short = false): Draft {
  const { body, ask, brief } = PICK_UP[voice % PICK_UP.length](accountName);
  const quiet = quietFor(days);
  // Quoted, because a deal's name is a title and rarely fits a sentence.
  const topic = `“${dealName}”`;
  return {
    subject: `Picking up: ${dealName}`,
    paragraphs: [
      `It has been ${quiet} since we last spoke, and I would like to pick ${topic} back up.`,
      ...(short ? [brief] : [body, ask]),
    ],
    facts: [
      { phrase: quiet, source: `Last activity ${days} days ago` },
      { phrase: topic, source: "The open deal on this account" },
    ],
    by: "example",
  };
}

/** Asking someone who already writes back for time in person. */
export function meetingDraft({ dealName }: About, short = false): Draft {
  const topic = `“${dealName}”`;
  return {
    subject: `20 minutes on ${dealName}`,
    paragraphs: [
      `Thank you for the thoughtful replies on ${topic}. I think we would get further in a short call than in another email.`,
      ...(short ? [] : ["I will bring a one-page plan for a first test, and you can tell me where it is wrong."]),
      "Does Tuesday or Thursday suit you?",
    ],
    facts: [{ phrase: topic, source: "The open deal on this account" }],
    by: "example",
  };
}

/** A first hello to someone the deal will need. */
export function helloDraft({ accountName, dealName }: About, through: string | null, short = false): Draft {
  const topic = `“${dealName}”`;
  return {
    subject: `${dealName}: a quick hello`,
    paragraphs: [
      through
        ? `I have been talking with ${through} about ${topic}, and your name came up as someone whose view matters.`
        : `I am working with your colleagues at ${accountName} on ${topic}, and I would value your view before it goes further.`,
      short ? "Do you have ten minutes this week?" : "If you have ten minutes, I would like to hear what would make this worth your time, and what would not.",
    ],
    facts: [
      { phrase: topic, source: "The open deal on this account" },
      ...(through ? [{ phrase: through, source: "The person you are already talking to" }] : []),
    ],
    by: "example",
  };
}

/** A short note while the news is still fresh. */
export function newsDraft({ accountName, title, source, unitName, short }: { accountName: string; title: string; source?: string; unitName?: string; short?: boolean }): Draft {
  // Something read on the web is quoted; a signal of our own is only named, the way a person would.
  const headline = source || !unitName ? `“${title.replace(/[.\s]+$/, "")}”` : `the changes in ${unitName}`;
  return {
    subject: source || !unitName ? `Your news at ${accountName}` : `The changes in ${unitName}`,
    paragraphs: [
      source || !unitName ? `I read this and thought of your team: ${headline}.` : `I saw ${headline} at ${accountName}, and thought of your team.`,
      ...(short ? [] : ["Changes like that usually move a few plans forward and push a few back. If yours is moving forward, I have seen what tends to help in the first month, and what doesn’t."]),
      "Worth 15 minutes this week?",
    ],
    facts: [{ phrase: headline, source: source ?? title }],
    by: "example",
  };
}
