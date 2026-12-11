import type { AccountSeed, SellerPreset, SellerProfile, SellerRole } from "@/domain/profile";
import type { AccountCommercial } from "@/domain/commercial";
import type { Territory } from "@/domain/types";
import { territory as vercelTerritory } from "../index";
import { COMMERCIAL as VERCEL_COMMERCIAL } from "../commercial";
import { buildTerritoryFromProfile } from "./build";
import { STARTER_ID, STARTER_PROFILE, archetypeProfile, archetypeSeeds, classifySeller, starterSeeds } from "./archetypes";
import { vercel } from "./presets/vercel";
import { stripe } from "./presets/stripe";
import { ramp } from "./presets/ramp";
import { anthropic } from "./presets/anthropic";
import { openai } from "./presets/openai";
import { cursor } from "./presets/cursor";
import { cognition } from "./presets/cognition";
import { datadog } from "./presets/datadog";
import { snowflake } from "./presets/snowflake";
import { databricks } from "./presets/databricks";
import { baseten } from "./presets/baseten";
import { exa } from "./presets/exa";

export { buildTerritoryFromProfile } from "./build";
export { ARCHETYPE_LABEL, STARTER_ID, STARTER_PROFILE, archetypeProfile, archetypeSeeds, classifySeller, starterSeeds } from "./archetypes";

/** Every curated seller: found by name, alias or `?seller=` link. */
export const PRESETS: SellerPreset[] = [vercel, stripe, ramp, anthropic, openai, databricks, baseten, exa, datadog, cursor, cognition, snowflake];

/**
 * The sellers the onboarding card shows as logo cubes, laid out five over
 * four. The order is a colour arrangement: the two white cubes (Anthropic,
 * OpenAI) sit in different rows and never touch, and neither do two blues or
 * two greens. The other presets still open by name or link.
 *
 *   black   white   indigo   lime   blue
 *      purple   green    red    white
 */
export const FEATURED: SellerPreset[] = [vercel, anthropic, stripe, ramp, exa, datadog, baseten, databricks, openai];

/** A first visit opens on a neutral starter territory until the viewer names their company. */
export const DEFAULT_PROFILE: SellerProfile = STARTER_PROFILE;

/** Everything the store needs for one seller. */
export interface ActiveTerritory {
  profile: SellerProfile;
  territory: Territory;
  commercial: Record<string, AccountCommercial>;
  /** Seeds behind a generated territory (absent for the hand-built Vercel territory). */
  seeds?: AccountSeed[];
}

function normalize(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.,]+$/, "");
}

export function findPreset(input: string): SellerPreset | undefined {
  const q = normalize(input);
  if (!q) return undefined;
  return PRESETS.find((p) => p.profile.id === q || p.aliases.includes(q));
}

export function presetById(id: string): SellerPreset | undefined {
  return PRESETS.find((p) => p.profile.id === id);
}

/**
 * The profile and seeds for whatever the user typed: a preset when we know the
 * company, otherwise a deterministic archetype.
 */
export function profileForCompany(company: string, role: SellerRole): { profile: SellerProfile; seeds?: AccountSeed[]; preset: boolean } {
  const preset = findPreset(company);
  if (preset) return { profile: { ...preset.profile, role }, preset: true };
  const archetype = classifySeller(company);
  return { profile: archetypeProfile(company, role, archetype), seeds: archetypeSeeds(archetype), preset: false };
}

/** Build the active territory for a profile (and, for researched profiles, its seeds). */
export function resolveTerritory(profile: SellerProfile, seeds?: AccountSeed[]): ActiveTerritory {
  if (profile.id === vercel.profile.id && !seeds?.length) {
    return { profile, territory: vercelTerritory, commercial: VERCEL_COMMERCIAL };
  }
  const resolved = seeds?.length
    ? seeds
    : profile.id === STARTER_ID
      ? starterSeeds()
      : (presetById(profile.id)?.seeds ?? archetypeSeeds(profile.archetype));
  const built = buildTerritoryFromProfile(profile, resolved);
  return { profile, territory: built.territory, commercial: built.commercial, seeds: resolved };
}

export const DEFAULT_TERRITORY: ActiveTerritory = resolveTerritory(DEFAULT_PROFILE);
