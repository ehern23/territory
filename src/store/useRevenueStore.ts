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
  records?: Partial<Record<ContextSource, Record<string, AccountContext>>>;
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

// Older saves only have the merged result. Retain it while connected,
// but never guess which fields from a mixed record survive disconnection.
export function sourceRecords(cur: ProfileContext) {
  const records: NonNullable<ProfileContext["records"]> = { ...cur.records };
  if (!cur.records)
    for (const [id, c] of Object.entries(cur.accounts)) {
      if (c.sources.length === 1) (records[c.sources[0]] ??= {})[id] = c;
    }
  return records;
}
function combine(records: NonNullable<ProfileContext["records"]>) {
  const accounts: ProfileContext["accounts"] = {};
  for (const group of Object.values(records))
    for (const [id, c] of Object.entries(group)) accounts[id] = mergeContext(accounts[id], c);
  return accounts;
}
interface RevenueState {
  byProfile: Record<string, ProfileContext>;
  apply: (
    profileId: string,
    source: ContextSource,
    result: Pick<ImportResult, "kind" | "matched" | "unmatched" | "rows">,
  ) => void;
  clear: (profileId: string, source?: ContextSource) => void;
}

export const useRevenueStore = create<RevenueState>((set, get) => ({
  byProfile: read(),
  apply: (profileId, source, result) => {
    const cur = get().byProfile[profileId] ?? { accounts: {}, log: [] };
    const records = sourceRecords(cur);
    const own = { ...records[source] };
    records[source] = own;
    const accounts = { ...cur.accounts };
    for (const [id, c] of Object.entries(result.matched)) {
      own[id] = mergeContext(own[id], { ...c, sources: [source] });
      accounts[id] = { ...mergeContext(accounts[id], own[id]), owner: c.owner ?? accounts[id]?.owner };
    }
    const next = {
      ...get().byProfile,
      [profileId]: {
        accounts,
        records,
        log: [
          ...cur.log.slice(-11),
          {
            source,
            kind: result.kind,
            at: new Date().toISOString(),
            matched: Object.keys(result.matched).length,
            rows: result.rows,
            unmatched: result.unmatched.slice(0, 8),
          },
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
      const records = sourceRecords(cur);
      delete records[source];
      const accounts = combine(records);
      next = {
        ...get().byProfile,
        [profileId]: { accounts, records, log: cur.log.filter((l) => l.source !== source) },
      };
    }
    set({ byProfile: next });
    write(next);
  },
}));
