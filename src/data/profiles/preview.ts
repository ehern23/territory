import { findPreset } from "./index";
import type { SellerPreset, SellerRole } from "@/domain/profile";

const ROLES = ["AE", "SDR", "AM"] as const;

/**
 * A shareable deep link: `?seller=anthropic` (any preset id or alias, any
 * case), optionally `&role=SDR`. Unknown sellers are ignored.
 */
export function sellerFromSearch(search: string): { preset: SellerPreset; role: SellerRole } | null {
  const q = new URLSearchParams(search);
  const name = q.get("seller");
  if (!name) return null;
  const preset = findPreset(name.replace(/[-_]+/g, " "));
  if (!preset) return null;
  const asked = (q.get("role") ?? "").toUpperCase();
  const role = (ROLES as readonly string[]).includes(asked) ? (asked as SellerRole) : preset.profile.role;
  return { preset, role };
}

/** Share links always open with a clean sample, including in a returning seller's browser. */
export function isSellerPreview() {
  return typeof window !== "undefined" && !!sellerFromSearch(window.location?.search ?? "");
}
