import { z } from "zod";
import { ExaError, exaConfigured, exaSearch, toWebHits } from "@/lib/exa";
import { intelQueries, normalizeHits, rankSignals, type WebHit } from "@/domain/intel";
import type { Signal, SignalLane } from "@/domain/types";

/**
 * POST /api/intel  { accounts: [{ id, name, ticker?, units? }], focus? }
 *
 * Live account intelligence from Exa: buying signals and headwinds from the
 * news, open roles from careers pages, and leaders' public LinkedIn posts.
 * Answers `{ source: "live", accounts: { [id]: { signals, fetchedAt } } }`.
 *
 * Without EXA_API_KEY it returns 501 and the client keeps the built-in demo
 * signals. Excluded from the static preview build (see next.config.ts).
 *
 * Cost guards for a public demo: at most four accounts per request, raw
 * search results cached per company and focus for the day, and a per-client
 * budget of accounts per window. The cache is in memory, so it resets with
 * the server instance; the browser keeps its own copy for the day as well.
 */

export const maxDuration = 60;

const MAX_ACCOUNTS = 4;
const CACHE_LIMIT = 300;
const WINDOW_MS = 10 * 60_000;
const ACCOUNTS_PER_WINDOW = 40;

interface CachedHits {
  day: string;
  fetchedAt: string;
  lanes: Partial<Record<SignalLane, WebHit[]>>;
}
const cache = new Map<string, CachedHits>();
const budget = new Map<string, number[]>();

const Body = z.object({
  accounts: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        name: z.string().min(2).max(80),
        ticker: z.string().max(12).optional(),
        units: z
          .array(z.object({ id: z.string().max(120), name: z.string().max(120), shortName: z.string().max(60).optional() }))
          .max(12)
          .optional(),
      }),
    )
    .min(1)
    .max(MAX_ACCOUNTS),
  focus: z.string().max(80).optional(),
  /** Search again even if today's results are cached (still counts against the client's budget). */
  fresh: z.boolean().optional(),
});

function error(status: number, message: string) {
  return Response.json({ error: message }, { status });
}

function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
}

/** Spend `n` accounts of this client's budget; false when it is used up. */
function spend(request: Request, n: number): boolean {
  const key = clientKey(request);
  const now = Date.now();
  const recent = (budget.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length + n > ACCOUNTS_PER_WINDOW) return false;
  for (let i = 0; i < n; i++) recent.push(now);
  budget.set(key, recent);
  if (budget.size > 2000) budget.clear();
  return true;
}

/**
 * GET /api/intel: is live intelligence switched on here? For a quick check
 * after setting the key on a deployment. Never reveals the key.
 */
export async function GET() {
  return Response.json({ configured: exaConfigured(), provider: "exa", lanes: ["buying", "hiring", "leaders"] });
}

export async function POST(request: Request) {
  if (!exaConfigured()) {
    return error(501, "Live intelligence is not configured on this deployment. Showing demo signals.");
  }

  let parsed: z.infer<typeof Body>;
  try {
    parsed = Body.parse(await request.json());
  } catch {
    return error(400, `Expected { accounts: [{ id, name }] } with 1 to ${MAX_ACCOUNTS} accounts.`);
  }

  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const focus = parsed.focus?.trim().slice(0, 60) || undefined;
  const keyFor = (name: string) => `${name.toLowerCase().trim()}|${focus ?? ""}`;

  if (parsed.fresh) for (const a of parsed.accounts) cache.delete(keyFor(a.name));
  const uncached = parsed.accounts.filter((a) => cache.get(keyFor(a.name))?.day !== day);
  if (uncached.length > 0 && !spend(request, uncached.length)) {
    return error(429, "Live intelligence limit reached for now. Try again in a few minutes.");
  }

  const out: Record<string, { signals: Signal[]; fetchedAt: string; partial?: boolean }> = {};
  const failures: Record<string, string> = {};
  let rateLimited = false;

  // Accounts one after another (each runs its three searches in parallel), so
  // a burst stays within Exa's per-second limits.
  for (const account of parsed.accounts) {
    const key = keyFor(account.name);
    let entry = cache.get(key);
    if (!entry || entry.day !== day) {
      const queries = intelQueries(account, now, focus);
      const settled = await Promise.allSettled(
        queries.map((q) =>
          exaSearch({
            query: q.query,
            category: q.category,
            includeDomains: q.includeDomains,
            startPublishedDate: q.startPublishedDate,
            numResults: q.numResults,
            type: "auto",
            contents: { highlights: { numSentences: 2, highlightsPerUrl: 1 } },
          }),
        ),
      );
      const lanes: CachedHits["lanes"] = {};
      settled.forEach((r, i) => {
        if (r.status === "fulfilled") lanes[queries[i].lane] = toWebHits(r.value.results);
        else if (r.reason instanceof ExaError && r.reason.status === 429) rateLimited = true;
      });
      if (Object.keys(lanes).length === 0) {
        const reason = settled.find((r): r is PromiseRejectedResult => r.status === "rejected")?.reason;
        failures[account.id] = reason instanceof Error ? reason.message : "Search failed";
        continue;
      }
      entry = { day, fetchedAt: new Date(now).toISOString(), lanes };
      // Only complete answers are cached; a partial one is tried again next time.
      if (Object.keys(lanes).length === queries.length) {
        if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
        cache.set(key, entry);
      }
    }
    const signals = (Object.entries(entry.lanes) as [SignalLane, WebHit[]][]).flatMap(([lane, hits]) =>
      normalizeHits({ account, lane, hits, now }),
    );
    out[account.id] = {
      signals: rankSignals(signals, 6),
      fetchedAt: entry.fetchedAt,
      ...(Object.keys(entry.lanes).length < 3 ? { partial: true } : {}),
    };
  }

  if (Object.keys(out).length === 0) {
    return error(rateLimited ? 429 : 502, rateLimited ? "Exa is rate limiting; try again shortly." : "Live intelligence failed for every account.");
  }
  return Response.json({ source: "live", accounts: out, failures });
}
