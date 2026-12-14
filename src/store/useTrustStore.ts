import { isSellerPreview } from "@/data/profiles/preview";
import { create } from "zustand";
import { TRUST_AFTER, type ChoreKind } from "@/domain/day";

/**
 * How much the seller lets Territory do alone. It starts at nothing and grows
 * one kind of task at a time: after a few yeses of the same kind the falcon
 * offers to take that kind over. Whatever it then does alone is shown, and
 * can be handed back at any time. Remembered on this device.
 */

const KEY = "territory.trust.v1";

interface Saved {
  yes: Partial<Record<ChoreKind, number>>;
  /** The count of yeses when the seller last said "keep asking me". */
  declinedAt: Partial<Record<ChoreKind, number>>;
  handles: ChoreKind[];
}

interface TrustStore extends Saved {
  approve: (kind: ChoreKind) => void;
  /** The seller's answer to "want me to handle these?", or to taking it back. */
  handle: (kind: ChoreKind, on: boolean) => void;
}

const NOTHING: Saved = { yes: {}, declinedAt: {}, handles: [] };

function load(): Saved {
  try {
    const raw = typeof window === "undefined" || isSellerPreview() ? null : window.localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<Saved>) : null;
    return saved ? { yes: saved.yes ?? {}, declinedAt: saved.declinedAt ?? {}, handles: Array.isArray(saved.handles) ? saved.handles : [] } : NOTHING;
  } catch {
    return NOTHING;
  }
}

function save({ yes, declinedAt, handles }: Saved) {
  try {
    if (isSellerPreview()) return;
    window.localStorage.setItem(KEY, JSON.stringify({ yes, declinedAt, handles }));
  } catch {
    // Storage blocked: it asks again next time, which is the safe way to forget.
  }
}

export const useTrustStore = create<TrustStore>((set, get) => ({
  ...load(),
  approve: (kind) => {
    set((s) => ({ yes: { ...s.yes, [kind]: (s.yes[kind] ?? 0) + 1 } }));
    save(get());
  },
  handle: (kind, on) => {
    set((s) => ({
      handles: on ? [...new Set([...s.handles, kind])] : s.handles.filter((k) => k !== kind),
      declinedAt: on ? s.declinedAt : { ...s.declinedAt, [kind]: s.yes[kind] ?? 0 },
    }));
    save(get());
  },
}));

/** Has this kind been approved often enough, since the last time it was turned down, to offer? */
export function readyToOffer(s: Saved, kind: ChoreKind): boolean {
  return !s.handles.includes(kind) && (s.yes[kind] ?? 0) - (s.declinedAt[kind] ?? 0) >= TRUST_AFTER;
}
