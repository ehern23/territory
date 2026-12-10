import { z } from "zod";
import { ExaError, exaConfigured, exaSearch } from "@/lib/exa";
import { createBudget } from "@/lib/budget";
import { leadsFromHits, peopleQueries, rankLeads, type PersonLead } from "@/domain/prospecting";

/**
 * POST /api/prospects  { account: { id, name, units? }, personas: string[] }
 *
 * Finds the people behind an account's buying committee with Exa people
 * search: one search per buyer persona (at most five), keeping only public
 * profiles whose headline names the account as a current employer. Answers
 * `{ leads, fetchedAt }`: names, headlines, locations and profile links only,
 * no emails or phone numbers. 501 without EXA_API_KEY. Results are cached per
 * company and personas for the day (a lead's unit is a hint; the client falls
 * back to the first active unit when it doesn't match its territory).
 */

export const maxDuration = 60;

const budget = createBudget(12, 10 * 60_000);
const cache = new Map<string, { day: string; leads: PersonLead[]; fetchedAt: string }>();

const Body = z.object({
  account: z.object({
    id: z.string().min(1).max(80),
    name: z.string().min(2).max(80),
    units: z.array(z.object({ id: z.string().max(120), name: z.string().max(120), shortName: z.string().max(60).optional() })).max(12).optional(),
  }),
  personas: z.array(z.string().min(2).max(60)).min(1).max(8),
});

export async function POST(request: Request) {
  if (!exaConfigured()) return Response.json({ error: "People search is not configured on this deployment." }, { status: 501 });
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await request.json());
  } catch {
    return Response.json({ error: "Expected { account: { id, name }, personas: [...] }." }, { status: 400 });
  }
  const queries = peopleQueries(body.account, body.personas);
  const day = new Date().toISOString().slice(0, 10);
  const key = `${body.account.name.toLowerCase()}|${queries.map((q) => q.persona.toLowerCase()).join(",")}`;
  const hit = cache.get(key);
  if (hit?.day === day) return Response.json({ leads: hit.leads, fetchedAt: hit.fetchedAt, cached: true });
  if (!budget.spend(request)) return Response.json({ error: "People search limit reached for now. Try again in a few minutes." }, { status: 429 });

  const settled = await Promise.allSettled(
    queries.map((q) =>
      exaSearch({ query: q.query, category: "people", numResults: q.numResults, contents: { text: { maxCharacters: 600 } } }).then((r) =>
        leadsFromHits(
          body.account,
          q.persona,
          r.results.map((x) => ({ url: x.url, title: x.title, text: x.text ?? null })),
        ),
      ),
    ),
  );
  const ok = settled.filter((r): r is PromiseFulfilledResult<PersonLead[]> => r.status === "fulfilled");
  if (ok.length === 0) {
    const reason = (settled[0] as PromiseRejectedResult | undefined)?.reason;
    const status = reason instanceof ExaError && reason.status === 429 ? 429 : 502;
    return Response.json({ error: status === 429 ? "Exa is rate limiting; try again shortly." : "People search failed." }, { status });
  }
  const leads = rankLeads(ok.flatMap((r) => r.value), 12);
  const fetchedAt = new Date().toISOString();
  if (ok.length === settled.length) {
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
    cache.set(key, { day, leads, fetchedAt });
  }
  return Response.json({ leads, fetchedAt, partial: ok.length < settled.length });
}
