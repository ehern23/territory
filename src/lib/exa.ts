import type { WebHit } from "@/domain/intel";

/**
 * A minimal Exa search client for server code only (route handlers and
 * scripts). The key comes from EXA_API_KEY and never leaves the server.
 *
 * Retries rate limits and server errors a couple of times with backoff
 * (honouring Retry-After), and gives up quickly otherwise: every caller has a
 * demo fallback, so a slow answer is worse than none.
 */

const ENDPOINT = "https://api.exa.ai/search";

export interface ExaSearchRequest {
  query: string;
  category?: "news" | "company" | "research paper" | "pdf" | "personal site" | "financial report" | "people";
  includeDomains?: string[];
  excludeDomains?: string[];
  startPublishedDate?: string;
  numResults?: number;
  type?: "auto" | "fast" | "neural" | "keyword";
  contents?: {
    highlights?: { numSentences?: number; highlightsPerUrl?: number; query?: string };
    summary?: { query?: string; schema?: Record<string, unknown> };
    text?: { maxCharacters?: number } | boolean;
  };
}

export interface ExaResult {
  url: string;
  title?: string | null;
  publishedDate?: string | null;
  author?: string | null;
  highlights?: string[];
  summary?: string;
  text?: string;
}

export class ExaError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function exaConfigured(): boolean {
  return Boolean(process.env.EXA_API_KEY);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function exaSearch(
  body: ExaSearchRequest,
  opts: { timeoutMs?: number; retries?: number; signal?: AbortSignal } = {},
): Promise<{ results: ExaResult[]; cost: number }> {
  const key = process.env.EXA_API_KEY;
  if (!key) throw new ExaError("EXA_API_KEY is not set", 501);
  const retries = opts.retries ?? 2;
  let attempt = 0;
  for (;;) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 15_000);
    const onAbort = () => controller.abort();
    opts.signal?.addEventListener("abort", onAbort);
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { results?: ExaResult[]; costDollars?: { total?: number } };
        return { results: data.results ?? [], cost: data.costDollars?.total ?? 0 };
      }
      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && attempt < retries) {
        const after = Number(res.headers.get("retry-after"));
        await sleep(Number.isFinite(after) && after > 0 ? Math.min(after * 1000, 8000) : 700 * 2 ** attempt);
        attempt += 1;
        continue;
      }
      const text = await res.text().catch(() => "");
      throw new ExaError(`Exa ${res.status}${text ? `: ${text.slice(0, 160)}` : ""}`, res.status);
    } catch (err) {
      if (err instanceof ExaError) throw err;
      if (attempt < retries && !opts.signal?.aborted) {
        await sleep(700 * 2 ** attempt);
        attempt += 1;
        continue;
      }
      throw new ExaError(controller.signal.aborted ? "Exa request timed out" : "Exa request failed", 504);
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
    }
  }
}

/** Exa results in the shape the intelligence domain reads. */
export function toWebHits(results: ExaResult[]): WebHit[] {
  return results.map((r) => ({
    url: r.url,
    title: r.title,
    publishedDate: r.publishedDate,
    author: r.author,
    text: r.summary || r.highlights?.join(" ") || r.text?.slice(0, 400) || null,
  }));
}
