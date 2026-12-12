import { isSellerPreview } from "@/data/profiles/preview";
import { create } from "zustand";
import type { Signal } from "@/domain/types";

/**
 * Live account intelligence on the client: what the web said about each
 * account today. Kept apart from the territory store on purpose: the
 * territory's own (demo) signals stay as they are and resets don't throw the
 * day's research away. Selectors merge the two when they build account views.
 *
 * `source` is what the whole territory is running on:
 * - "checking": the first request is out;
 * - "live": the server answered with Exa results (some accounts may still be loading);
 * - "demo": live intelligence isn't configured here, so only the built-in demo signals show;
 * - "static": the static preview build, which has no server.
 */
export type IntelSource = "checking" | "live" | "demo" | "static";

export interface AccountIntel {
  status: "queued" | "loading" | "live" | "failed";
  signals: Signal[];
  /** ISO time the server fetched these results. */
  fetchedAt?: string;
  /** True when served from today's browser cache rather than a new request. */
  cached?: boolean;
  /** One of the three searches failed; the others are shown. */
  partial?: boolean;
  error?: string;
}

interface IntelState {
  source: IntelSource;
  /** The territory these results belong to (results are dropped when it changes). */
  profileId: string | null;
  byAccount: Record<string, AccountIntel>;
  /** Short explanation for the UI when something went wrong territory-wide. */
  note: string | null;
  reset: (profileId: string, source?: IntelSource) => void;
  setSource: (source: IntelSource, note?: string | null) => void;
  setAccounts: (patch: Record<string, AccountIntel>) => void;
  /** Bumped by "Refresh live signals": search again, skipping today's caches. */
  refreshNonce: number;
  refresh: () => void;
}

export const useIntelStore = create<IntelState>((set) => ({
  source: "checking",
  profileId: null,
  byAccount: {},
  note: null,
  reset: (profileId, source = "checking") => set({ profileId, source, byAccount: {}, note: null }),
  setSource: (source, note = null) => set({ source, note }),
  setAccounts: (patch) => set((s) => ({ byAccount: { ...s.byAccount, ...patch } })),
  refreshNonce: 0,
  refresh: () => set((s) => ({ refreshNonce: s.refreshNonce + 1 })),
}));

/** Live signals per account, for the selectors. */
export function liveSignalsByAccount(byAccount: Record<string, AccountIntel>): Record<string, Signal[]> {
  const out: Record<string, Signal[]> = {};
  for (const [id, a] of Object.entries(byAccount)) if (a.signals.length) out[id] = a.signals;
  return out;
}

/* ------------------------------------------------------------------------ */
/* Today's browser cache                                                     */
/* ------------------------------------------------------------------------ */

const CACHE_KEY = "territory.intel.v2";

interface CacheFile {
  day: string;
  entries: Record<string, { signals: Signal[]; fetchedAt: string; partial?: boolean }>;
}

export function today(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

function readCache(): CacheFile | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const f = JSON.parse(raw) as CacheFile;
    return f && f.day === today() && f.entries ? f : null;
  } catch {
    return null;
  }
}

export function cacheKey(profileId: string, accountId: string, focus = "") {
  return `${profileId}|${accountId}|${focus}`;
}

/** Today's cached results for these keys (none from earlier days). */
export function loadCached(keys: string[]): Record<string, CacheFile["entries"][string]> {
  if (typeof window === "undefined" || isSellerPreview()) return {};
  const f = readCache();
  if (!f) return {};
  const out: Record<string, CacheFile["entries"][string]> = {};
  for (const k of keys) if (f.entries[k]) out[k] = f.entries[k];
  return out;
}

/** Forget today's cached results for these keys (before a refresh). */
export function dropCached(keys: string[]) {
  if (typeof window === "undefined" || isSellerPreview()) return;
  try {
    const f = readCache();
    if (!f) return;
    for (const k of keys) delete f.entries[k];
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(f));
  } catch {
    // Nothing to drop.
  }
}

export function saveCached(entries: CacheFile["entries"]) {
  if (typeof window === "undefined" || isSellerPreview()) return;
  try {
    const f = readCache() ?? { day: today(), entries: {} };
    f.entries = { ...f.entries, ...entries };
    // A territory is eight accounts; a few territories a day is plenty.
    const keys = Object.keys(f.entries);
    for (const k of keys.slice(0, Math.max(0, keys.length - 64))) delete f.entries[k];
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(f));
  } catch {
    // Storage full or blocked: the results still show for this visit.
  }
}
