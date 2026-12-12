import { isSellerPreview } from "@/data/profiles/preview";
import { create } from "zustand";
import { mergeContext, type AccountContext, type ContextSource, type ImportResult } from "@/domain/revenueContext";

/**
 * Context from the seller's revenue tools (CRM, call recorder), per seller
 * profile, remembered in this browser. Filled by report imports or a direct
 * Salesforce sync; read by the selectors (real last touch, contacts,
 * opportunities, calls).
 */

const KEY = "territory.revenue.v1";

export interface ProfileContext {
  accounts: Record<string, AccountContext>;
  /** Last import or sync per tool. */
  log: { source: ContextSource; kind: string; at: string; matched: number; rows: number; unmatched: string[] }[];
}

function read(): Record<string, ProfileContext> {
  if (typeof window === "undefined" || isSellerPreview()) return {};
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Record<string, ProfileContext>;
  } catch {
    return {};
  }
}

function write(v: Record<string, ProfileContext>) {
  try {
    if (isSellerPreview()) return;
    window.localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    // Too large or blocked: kept for this visit only.
  }
}

interface RevenueState {
  byProfile: Record<string, ProfileContext>;
  apply: (profileId: string, source: ContextSource, result: Pick<ImportResult, "kind" | "matched" | "unmatched" | "rows">) => void;
  clear: (profileId: string, source?: ContextSource) => void;
}

export const useRevenueStore = create<RevenueState>((set, get) => ({
  byProfile: read(),
  apply: (profileId, source, result) => {
    const cur = get().byProfile[profileId] ?? { accounts: {}, log: [] };
    const accounts = { ...cur.accounts };
    for (const [id, c] of Object.entries(result.matched)) accounts[id] = mergeContext(accounts[id], { ...c, sources: [source] });
    const next = {
      ...get().byProfile,
      [profileId]: {
        accounts,
        log: [
          ...cur.log.slice(-11),
          { source, kind: result.kind, at: new Date().toISOString(), matched: Object.keys(result.matched).length, rows: result.rows, unmatched: result.unmatched.slice(0, 8) },
        ],
      },
    };
    set({ byProfile: next });
    write(next);
  },
  clear: (profileId, source) => {
    const cur = get().byProfile[profileId];
    if (!cur) return;
    let next: Record<string, ProfileContext>;
    if (!source) {
      next = { ...get().byProfile };
      delete next[profileId];
    } else {
      // Dropping one tool: keep accounts other tools contributed to, without that tool's tag.
      const accounts: Record<string, AccountContext> = {};
      for (const [id, c] of Object.entries(cur.accounts)) {
        const sources = c.sources.filter((s) => s !== source);
        if (sources.length) accounts[id] = { ...c, sources };
      }
      next = { ...get().byProfile, [profileId]: { accounts, log: cur.log.filter((l) => l.source !== source) } };
    }
    set({ byProfile: next });
    write(next);
  },
}));
