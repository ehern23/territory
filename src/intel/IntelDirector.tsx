"use client";

import { useEffect } from "react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { cacheKey, dropCached, loadCached, saveCached, useIntelStore, type AccountIntel } from "@/store/useIntelStore";
import type { Account, Signal } from "@/domain/types";
import { restoreTrackedPeople } from "./people";
import { usePeopleStore } from "@/store/usePeopleStore";

/**
 * Fetches live intelligence for the territory in the background. Renders
 * nothing and never blocks the forest: the scene and panels draw from demo
 * data at once, and live signals fold in as they arrive.
 *
 * - Today's results come from the browser cache first; only the rest are asked for.
 * - Four accounts per request, one request at a time, the open account first.
 * - 501 (not configured) switches the territory to demo and stops; 429 waits and
 *   tries again a couple of times; other failures mark those accounts and move on.
 * - A new territory cancels whatever is in flight.
 */

const STATIC_BUILD = process.env.NEXT_PUBLIC_TERRITORY_STATIC === "1";
const BATCH = 4;
const GAP_MS = 1200;
const START_DELAY_MS = 2500;
const RATE_LIMIT_WAIT_MS = 45_000;
const REQUEST_TIMEOUT_MS = 55_000;

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    });
  });

function payload(a: Account) {
  return {
    id: a.id,
    name: a.name,
    ticker: a.ticker,
    units: a.businessUnits.slice(0, 12).map((u) => ({ id: u.id, name: u.name, shortName: u.shortName })),
  };
}

interface ServerAnswer {
  accounts?: Record<string, { signals: Signal[]; fetchedAt: string; partial?: boolean }>;
  failures?: Record<string, string>;
}

async function run(profileId: string, focus: string, signal: AbortSignal, fresh = false) {
  const intel = useIntelStore.getState();
  const accounts = useTerritoryStore.getState().accounts;
  if (fresh) dropCached(accounts.map((a) => cacheKey(profileId, a.id, focus)));

  // 1. Today's cache.
  const cached = loadCached(accounts.map((a) => cacheKey(profileId, a.id, focus)));
  const fromCache: Record<string, AccountIntel> = {};
  for (const a of accounts) {
    const hit = cached[cacheKey(profileId, a.id, focus)];
    if (hit) fromCache[a.id] = { status: "live", signals: hit.signals, fetchedAt: hit.fetchedAt, partial: hit.partial, cached: true };
  }
  if (Object.keys(fromCache).length) {
    intel.setAccounts(fromCache);
    intel.setSource("live");
  }
  const todo = accounts.filter((a) => !fromCache[a.id]);
  if (todo.length === 0) return;
  intel.setAccounts(Object.fromEntries(todo.map((a) => [a.id, { status: "queued", signals: [] } satisfies AccountIntel])));

  await sleep(fresh ? 0 : START_DELAY_MS, signal);

  let rateLimitRetries = 2;
  const remaining = [...todo];
  while (remaining.length && !signal.aborted) {
    // The account the seller is looking at jumps the queue.
    const active = useTerritoryStore.getState().activeAccountId;
    const i = remaining.findIndex((a) => a.id === active);
    if (i > 0) remaining.unshift(...remaining.splice(i, 1));
    const batch = remaining.splice(0, BATCH);
    useIntelStore.getState().setAccounts(Object.fromEntries(batch.map((a) => [a.id, { status: "loading", signals: [] } satisfies AccountIntel])));

    let res: Response | null = null;
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
    try {
      res = await fetch("/api/intel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accounts: batch.map(payload), focus: focus || undefined, fresh: fresh || undefined }),
        signal: timeout,
      });
    } catch {
      res = null;
    }
    if (signal.aborted) return;

    if (res && [404, 405, 501].includes(res.status)) {
      // Not configured here: the territory runs on its demo signals.
      const s = useIntelStore.getState();
      if (!Object.values(s.byAccount).some((a) => a.status === "live")) {
        s.setSource("demo", "Live intelligence isn't configured on this deployment.");
      }
      s.setAccounts(Object.fromEntries([...batch, ...remaining].map((a) => [a.id, { status: "failed", signals: [], error: "Not configured" } satisfies AccountIntel])));
      return;
    }
    if (res?.status === 429 && rateLimitRetries > 0) {
      rateLimitRetries -= 1;
      remaining.unshift(...batch);
      useIntelStore.getState().setAccounts(Object.fromEntries(batch.map((a) => [a.id, { status: "queued", signals: [] } satisfies AccountIntel])));
      await sleep(RATE_LIMIT_WAIT_MS, signal);
      continue;
    }

    const data = res?.ok ? ((await res.json().catch(() => null)) as ServerAnswer | null) : null;
    const patch: Record<string, AccountIntel> = {};
    const toCache: Parameters<typeof saveCached>[0] = {};
    for (const a of batch) {
      const got = data?.accounts?.[a.id];
      if (got && Array.isArray(got.signals)) {
        patch[a.id] = { status: "live", signals: got.signals, fetchedAt: got.fetchedAt, partial: got.partial };
        toCache[cacheKey(profileId, a.id, focus)] = got;
      } else {
        patch[a.id] = {
          status: "failed",
          signals: [],
          error: data?.failures?.[a.id] ?? (res ? (res.status === 429 ? "Rate limited" : `Error ${res.status}`) : "Network error"),
        };
      }
    }
    const s = useIntelStore.getState();
    if (s.profileId !== profileId) return;
    s.setAccounts(patch);
    saveCached(toCache);
    if (Object.values(patch).some((p) => p.status === "live")) s.setSource("live");
    else if (s.source === "checking" && remaining.length === 0) s.setSource("demo", "Live intelligence is unavailable right now.");

    // A ripple at each tree whose news is in, so the forest answers where the account lives.
    const t = useTerritoryStore.getState();
    if (!t.demo.active) {
      for (const [id, p] of Object.entries(patch)) if (p.status === "live" && p.signals.length) t.pulseAccount(id, "signal");
    }

    if (remaining.length) await sleep(GAP_MS, signal);
  }
}

export function IntelDirector() {
  const profileId = useTerritoryStore((s) => s.profile.id);
  const focus = useTerritoryStore((s) => s.profile.category);
  const accounts = useTerritoryStore((s) => s.accounts);
  const nonce = useIntelStore((s) => s.refreshNonce);

  useEffect(() => {
    if (STATIC_BUILD || typeof fetch === "undefined") {
      useIntelStore.getState().reset(profileId, "static");
      return;
    }
    useIntelStore.getState().reset(profileId, "checking");
    const controller = new AbortController();
    void run(profileId, focus, controller.signal, nonce > 0);
    return () => controller.abort();
  }, [profileId, focus, accounts, nonce]);

  // People the seller added from people search come back after a reset or reload.
  useEffect(() => {
    usePeopleStore.getState().clearSearches();
    restoreTrackedPeople();
    let last = useTerritoryStore.getState().prospectsById;
    let demo = useTerritoryStore.getState().demo.active;
    return useTerritoryStore.subscribe((s) => {
      if (s.prospectsById === last && s.demo.active === demo) return;
      last = s.prospectsById;
      demo = s.demo.active;
      restoreTrackedPeople();
    });
  }, [profileId]);

  return null;
}
