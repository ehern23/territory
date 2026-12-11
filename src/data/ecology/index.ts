import raw from "./profiles.json";

/**
 * Ecology profiles: what a real forest of each biome contains, researched
 * once with Exa (scripts/research-ecology.mjs) and committed as JSON with its
 * sources. Nothing here calls the network; the scene reads the profile and
 * `castPlan` turns it into which animals and behaviours to show.
 */

export type Abundance = "common" | "uncommon" | "rare" | "absent";

export type AnimalKey =
  | "deer"
  | "elk"
  | "moose"
  | "bison"
  | "black-bear"
  | "grizzly-bear"
  | "wolf"
  | "mountain-lion"
  | "rabbit"
  | "squirrel"
  | "bald-eagle"
  | "osprey"
  | "songbirds"
  | "owl"
  | "salmon";

export type BehaviourKey =
  | "salmon-run"
  | "bear-fishing"
  | "eagle-nesting"
  | "elk-rut"
  | "seasonal-migration"
  | "songbird-migration"
  | "wolf-pack-hunting";

export interface Source {
  url: string;
  title: string | null;
}

export interface EcologyProfile {
  id: string;
  place: string;
  question: string;
  researchedAt: string;
  provider: string;
  costUsd: number;
  animals: { items: { key: AnimalKey; abundance: Abundance; note: string }[]; sources: Source[] };
  behaviours: { items: { key: BehaviourKey; occurs: boolean; months: number[]; note: string }[]; sources: Source[] };
  plants: { items: { name: string; layer: "canopy" | "understorey" | "ground"; note: string }[]; sources: Source[] };
  corrections: { target: string; reason: string; sources: Source[]; evidence: string }[];
}

const PROFILES = (raw as unknown as { profiles: Record<string, EcologyProfile> }).profiles;

export function ecologyFor(biome: string): EcologyProfile | null {
  return PROFILES[biome] ?? null;
}

/** Month (1-12) of a day of the year, in a non-leap year. */
export function monthOfDay(dayOfYear: number): number {
  const ends = [31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
  const d = ((Math.round(dayOfYear) - 1 + 365) % 365) + 1;
  return ends.findIndex((e) => d <= e) + 1;
}

export const MONTH_NAME = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The walking visitors the scene can draw. */
export type VisitorKey = "wolf" | "moose" | "bison" | "black-bear" | "grizzly-bear" | "elk" | "mountain-lion";
const VISITOR_KEYS: VisitorKey[] = ["wolf", "moose", "bison", "black-bear", "grizzly-bear", "elk", "mountain-lion"];
const WEIGHT: Record<Abundance, number> = { common: 3, uncommon: 2, rare: 1, absent: 0 };
/** Animals that are present but seldom seen: they cross the view rarely, however common. */
const ELUSIVE = new Set<VisitorKey>(["mountain-lion"]);

export interface CastPlan {
  /** Visitors and how often each crosses (absent animals are left out). */
  visitors: { key: VisitorKey; weight: number }[];
  /** Salmon leaping in the rivers: a run is on this month. */
  salmonRun: boolean;
  /** A bear wading at the salmon pool, fishing. */
  bearFishing: boolean;
  /** An eagle nest in a tall tree by the water… */
  eagleNest: boolean;
  /** …with a pair tending it (nesting season); otherwise a lone eagle perches on it now and then. */
  eaglesNesting: boolean;
  /** Elk bugling: the rut is on. */
  elkRut: boolean;
  /** Migrants are passing through: more songbirds in the flocks. */
  songbirdPassage: boolean;
  /** One line per behaviour, for the wildlife panel. */
  happening: string[];
}

function inSeason(p: EcologyProfile, key: BehaviourKey, month: number): boolean {
  const b = p.behaviours.items.find((x) => x.key === key);
  return !!b?.occurs && b.months.includes(month);
}

function occurs(p: EcologyProfile, key: BehaviourKey): boolean {
  return !!p.behaviours.items.find((x) => x.key === key)?.occurs;
}

function abundance(p: EcologyProfile, key: AnimalKey): Abundance {
  return p.animals.items.find((a) => a.key === key)?.abundance ?? "absent";
}

/**
 * What the scene shows for a researched biome in a given month. Animals the
 * research says are absent never appear; behaviours appear only in the months
 * they happen.
 */
export function castPlan(p: EcologyProfile, month: number): CastPlan {
  const visitors = VISITOR_KEYS.map((key) => ({ key, weight: ELUSIVE.has(key) ? Math.min(1, WEIGHT[abundance(p, key)]) : WEIGHT[abundance(p, key)] })).filter(
    (v) => v.weight > 0,
  );
  const salmonRun = inSeason(p, "salmon-run", month) && abundance(p, "salmon") !== "absent";
  const bearsHere = abundance(p, "black-bear") !== "absent" || abundance(p, "grizzly-bear") !== "absent";
  const bearFishing = salmonRun && bearsHere && inSeason(p, "bear-fishing", month);
  const eagleNest = occurs(p, "eagle-nesting") && abundance(p, "bald-eagle") !== "absent";
  const eaglesNesting = eagleNest && inSeason(p, "eagle-nesting", month);
  const elkRut = abundance(p, "elk") !== "absent" && inSeason(p, "elk-rut", month);
  const songbirdPassage = inSeason(p, "songbird-migration", month);
  const m = MONTH_NAME[month - 1];
  const happening: string[] = [];
  if (salmonRun) happening.push(`Salmon are running upstream (${m})`);
  if (bearFishing) happening.push("Bears fish the salmon pools");
  if (eaglesNesting) happening.push("Bald eagles are tending their nest");
  else if (eagleNest) happening.push("A bald eagle nest stands by the river (nesting is in late winter to summer)");
  if (elkRut) happening.push("The elk rut is on: bulls bugle at dawn and dusk");
  if (songbirdPassage) happening.push("Migrating songbirds are passing through");
  return { visitors, salmonRun, bearFishing, eagleNest, eaglesNesting, elkRut, songbirdPassage, happening };
}

/** Animals the research found absent here, by name, for the panel ("not here: moose, wolves"). */
export function absentAnimals(p: EcologyProfile): AnimalKey[] {
  return p.animals.items.filter((a) => a.abundance === "absent").map((a) => a.key);
}

/** Every source behind a profile, de-duplicated. */
export function profileSources(p: EcologyProfile): Source[] {
  const all = [...p.animals.sources, ...p.behaviours.sources, ...p.plants.sources, ...p.corrections.flatMap((c) => c.sources)];
  return [...new Map(all.map((s) => [s.url, s])).values()];
}
