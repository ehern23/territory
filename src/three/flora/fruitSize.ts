import type { OpportunityMaturity } from "@/domain/types";
import { maturityRank } from "@/domain/opportunity";

/** Length of the stem a cluster hangs by, metres. */
export const STEM = 2.4;

/** Bigger deals bear more fruit. */
export const fruitCount = (value: number) => Math.max(1, Math.min(4, Math.round(value / 900_000)));

/** And bigger fruit, which grows with maturity too. Metres. */
export const fruitRadius = (value: number, maturity: OpportunityMaturity) =>
  2.1 * (0.95 + 0.35 * Math.sqrt(Math.min(4_000_000, value) / 3_000_000)) * (0.62 + 0.11 * maturityRank(maturity));
