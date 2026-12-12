/**
 * How the command bar matches what is typed. Every word has to land somewhere
 * on an entry: its title (best), or the other words it answers to. "pfizer
 * deals" finds Pfizer's deals; "pg" and "p&g" find Procter & Gamble.
 *
 * Pure and deterministic: there is no model behind the bar, so the same words
 * always bring back the same list.
 */

export interface Searchable {
  title: string;
  /** Other words it answers to: a person's role and company, an action's synonyms. */
  words?: string;
  /** Settles ties between entries that match equally well. */
  weight?: number;
}

/** Words that shape a question without saying what it is about. */
const FILLER = new Set(
  "a an and any are at can could do does for from give go has have hey how i in is it let list me my of on open please see show tell than that the there to us was we what whats when where wheres which who whos whose will with you".split(" "),
);

/** "AT&T’s" → ["atts"], "Procter & Gamble" → ["procter", "gamble"]. */
export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’.&]/g, "")
    .split(/[^a-z0-9$+]+/)
    .filter(Boolean);
}

/** What the query is about. If it is all filler ("who is"), the filler is all there is to go on. */
export function queryTokens(query: string): string[] {
  const all = tokens(query);
  const said = all.filter((t) => !FILLER.has(t));
  return said.length ? said : all;
}

const initials = (title: string[]) => (title.length > 1 ? title.map((w) => w[0]).join("") : "");

/** One letter wrong, missing, extra, or two swapped. */
export function nearly(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let x = a.length - 1;
  let y = b.length - 1;
  while (x >= i && y >= i && a[x] === b[y]) {
    x--;
    y--;
  }
  const left = x - i + 1;
  const right = y - i + 1;
  if (left <= 1 && right <= 1) return true;
  return left === 2 && right === 2 && a[i] === b[i + 1] && a[i + 1] === b[i];
}

/** How well one typed word fits: 0 when it doesn't. */
function fit(word: string, title: string[], short: string, others: string[], loose: boolean): number {
  let best = 0;
  title.forEach((t, i) => {
    const first = i === 0 ? 1.5 : 0;
    if (t === word) best = Math.max(best, 10 + first);
    else if (t.startsWith(word)) best = Math.max(best, 7.5 + first);
    else if (word.length >= 3 && t.includes(word)) best = Math.max(best, 4);
    else if (loose && word.length >= 4 && (nearly(word, t) || nearly(word, t.slice(0, word.length)))) best = Math.max(best, 3.5);
  });
  if (short && word.length >= 2 && short.startsWith(word)) best = Math.max(best, 9);
  for (const t of others) {
    if (t === word) best = Math.max(best, 5);
    else if (t.startsWith(word)) best = Math.max(best, 3);
    else if (loose && word.length >= 5 && nearly(word, t)) best = Math.max(best, 1.5);
  }
  return best;
}

/** 0 when any word of the query has nowhere to land. */
export function score(query: string[], entry: Searchable, loose = false): number {
  if (!query.length) return 0;
  const title = tokens(entry.title);
  const others = tokens(entry.words ?? "");
  const short = initials(title);
  let sum = 0;
  for (const word of query) {
    const s = fit(word, title, short, others, loose);
    if (!s) return 0;
    sum += s;
  }
  // The same fit on a shorter title is the closer match.
  return sum / query.length + (entry.weight ?? 0) + 1 / (1 + title.length);
}

/** Best first. Spelling is only forgiven when nothing matches as typed, and never when `strict`. */
export function rank<T extends Searchable>(query: string, entries: readonly T[], strict = false): { entry: T; score: number }[] {
  const q = queryTokens(query);
  const pass = (loose: boolean) =>
    entries
      .map((entry) => ({ entry, score: score(q, entry, loose) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score);
  const exact = pass(false);
  return exact.length || strict ? exact : pass(true);
}
