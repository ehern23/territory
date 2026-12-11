/**
 * A per-client allowance of paid calls in a rolling window, in memory (it
 * resets with the server instance). Best effort, for a public demo.
 */
export function createBudget(limit: number, windowMs: number) {
  const spent = new Map<string, number[]>();
  return {
    spend(request: Request, n = 1): boolean {
      const key = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
      const now = Date.now();
      const recent = (spent.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length + n > limit) return false;
      for (let i = 0; i < n; i++) recent.push(now);
      spent.set(key, recent);
      if (spent.size > 2000) spent.clear();
      return true;
    },
  };
}
