import type { SellerProfile } from "./profile";
import { quietFor, type Draft, type DraftFact } from "./letter";
import type { TourRescue } from "./tour";

/**
 * What Claude is told when it writes the tour's follow-up, and the checks its
 * letter has to pass before anyone sees it. Model output is data: a letter
 * that is too long, makes claims about money, or leaves a blank to fill is
 * dropped, and the page falls back to its built-in letter.
 */

/** Facts the letter may use, with the plain-words source shown beside them. */
export function followupFacts(r: TourRescue): Record<string, { fact: string; source: string }> {
  return {
    quiet: { fact: `They last spoke ${quietFor(r.days)} ago (${r.days} days).`, source: `Last activity ${r.days} days ago` },
    deal: { fact: `The open conversation is called "${r.dealName}".`, source: "The open deal on this account" },
    cares: { fact: `The seller's note on ${r.contact.first}: ${r.contact.cares}`, source: `Your note on ${r.contact.first}` },
    next: { fact: `The seller's planned next step: ${r.nextStep || "propose a short working session"}`, source: "Your planned next step" },
  };
}

export function followupPrompt(r: TourRescue, profile: Pick<SellerProfile, "company" | "product" | "productName">) {
  const facts = followupFacts(r);
  return {
    system: [
      `You write short follow-up emails for a seller at ${profile.company}, who reads and approves each one before it goes anywhere.`,
      `${profile.company} sells: ${profile.product}.`,
      "The letter should read like a thoughtful person wrote it in two minutes: warm, plain and specific, with one easy thing to say yes to.",
      "Keep it under 75 words in two or three short paragraphs. The page adds the greeting and the sign-off.",
      "Use only the facts given. The seller's notes are private: let them shape what you offer, and never quote them or mention having notes. Leave out prices, discounts, deadlines, other customers and results you were not given.",
      "Skip stock phrases such as checking in, circling back, touching base or hoping this finds them well. Do not use dashes to join clauses.",
    ].join("\n"),
    user: [
      `Write to ${r.contact.first} (${r.contact.name}, ${r.contact.title} at ${r.accountName}).`,
      "Facts:",
      ...Object.entries(facts).map(([id, f]) => `- ${id}: ${f.fact}`),
    ].join("\n"),
  };
}

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** The letter as the page will show it, or null if it should not be shown. */
export function checkDraft(raw: { subject: string; paragraphs: string[]; facts: { phrase: string; fact: string }[] }, r: TourRescue): Draft | null {
  const subject = tidy(raw.subject).slice(0, 80);
  const paragraphs = raw.paragraphs.map(tidy).filter(Boolean);
  const text = paragraphs.join(" ");
  const words = text.split(" ").length;
  if (!subject || paragraphs.length < 1 || paragraphs.length > 4 || words < 15 || words > 130) return null;
  // No prices, no unfilled blanks, no links.
  if (/[$€£]\s?\d|\[[^\]]*\]|\{[^}]*\}|https?:/i.test(`${subject} ${text}`)) return null;
  const known = followupFacts(r);
  const facts: DraftFact[] = [];
  for (const f of raw.facts) {
    const phrase = tidy(f.phrase);
    // Only facts we supplied, only words that are really in the letter, one mark per fact.
    if (!known[f.fact] || phrase.length < 3 || phrase.split(" ").length > 12 || !text.includes(phrase)) continue;
    if (facts.some((x) => x.source === known[f.fact].source || x.phrase.includes(phrase) || phrase.includes(x.phrase))) continue;
    facts.push({ phrase, source: known[f.fact].source });
  }
  return { subject, paragraphs, facts, by: "claude" };
}
