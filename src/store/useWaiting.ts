import { useMemo } from "react";
import type { Chore } from "@/domain/day";
import { useDayStore, waiting } from "./useDayStore";
import { useLearningStore } from "./useLearningStore";
import { useIntelStore } from "./useIntelStore";
import { useTerritoryStore } from "./useTerritoryStore";

/** What is waiting, kept current as the territory changes. */
export function useWaiting(): Chore[] {
  const accounts = useTerritoryStore((s) => s.accounts);
  const people = useTerritoryStore((s) => s.prospectsById);
  const units = useTerritoryStore((s) => s.businessUnitsById);
  const days = useTerritoryStore((s) => s.daysSince);
  const demo = useTerritoryStore((s) => s.demo.active);
  const live = useIntelStore((s) => s.byAccount);
  const answered = useDayStore((s) => s.answered);
  const changes = useLearningStore((s) => s.log.changes);
  // `waiting` reads the same state these name.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (demo ? [] : waiting()), [accounts, people, units, days, demo, live, answered, changes]);
}
