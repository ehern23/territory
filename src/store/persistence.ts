import { isSellerPreview } from "@/data/profiles/preview";
import type { AccountSeed, SellerProfile } from "@/domain/profile";

/**
 * Per-viewer memory of who is selling. Presets and archetypes are rebuilt from
 * the saved profile alone; researched territories also keep their seeds.
 * Storage can be missing or throw (private windows, blocked site data), so
 * every access is guarded and the app works without it.
 */

const SELLER_KEY = "territory.seller.v1";
const ONBOARDED_KEY = "territory.onboarded.v1";
const TOURED_KEY = "territory.toured.v1";
const NAME_KEY = "territory.name.v1";

export interface SavedSeller {
  profile: SellerProfile;
  seeds?: AccountSeed[];
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" || isSellerPreview() ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function saveSeller(profile: SellerProfile, seeds?: AccountSeed[] | null) {
  try {
    const value: SavedSeller = seeds?.length ? { profile, seeds } : { profile };
    storage()?.setItem(SELLER_KEY, JSON.stringify(value));
  } catch {
    // Quota or access errors: the choice simply isn't remembered.
  }
}

export function loadSavedSeller(): SavedSeller | null {
  try {
    const raw = storage()?.getItem(SELLER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSeller;
    const p = parsed?.profile;
    if (!p || typeof p.id !== "string" || typeof p.company !== "string" || typeof p.archetype !== "string") return null;
    return { profile: p, seeds: Array.isArray(parsed.seeds) && parsed.seeds.length > 0 ? parsed.seeds : undefined };
  } catch {
    return null;
  }
}

export function hasOnboarded(): boolean {
  try {
    return storage()?.getItem(ONBOARDED_KEY) === "1";
  } catch {
    return false;
  }
}

export function markOnboarded() {
  try {
    storage()?.setItem(ONBOARDED_KEY, "1");
  } catch {
    // ignore
  }
}

/** Shown around already, on a shared link. Kept apart from onboarding: a link never answers "who do you sell for?" for them. */
export function hasToured(): boolean {
  try {
    return storage()?.getItem(TOURED_KEY) === "1";
  } catch {
    return false;
  }
}

export function markToured() {
  try {
    storage()?.setItem(TOURED_KEY, "1");
  } catch {
    // ignore
  }
}

/** The viewer's first name, for the greeting. Empty when never given. */
export function loadViewerName(): string {
  try {
    return cleanName(storage()?.getItem(NAME_KEY) ?? "");
  } catch {
    return "";
  }
}

export function saveViewerName(name: string) {
  try {
    const clean = cleanName(name);
    if (clean) storage()?.setItem(NAME_KEY, clean);
    else storage()?.removeItem(NAME_KEY);
  } catch {
    // ignore
  }
}

/** First word only, trimmed and capped: "erik hernandez" greets as "Erik". */
export function cleanName(raw: string): string {
  const first = raw.trim().split(/\s+/)[0] ?? "";
  const capped = first.slice(0, 24);
  return capped ? capped[0].toLocaleUpperCase() + capped.slice(1) : "";
}
