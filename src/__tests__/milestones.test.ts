import { it, expect } from "vitest";
import { celebration } from "@/three/world/Milestones";
import { useTerritoryStore as store } from "@/store/useTerritoryStore";
import { presetById } from "@/data/profiles";
it("celebrates a new meeting and a new win only once", () => {
  store.getState().loadProfile(presetById("vercel")!.profile, null, { persist: false, announce: false });
  const s = store.getState();
  const p = Object.values(s.prospectsById).find(
    (p) => p.accountId === "starbucks" && p.relationshipStatus === "engaged",
  )!;
  s.setProspectStatus(p.id, "meeting");
  const m = store.getState();
  expect(celebration(m, s)).toEqual({ account: "starbucks", win: false });
  expect(celebration({ ...m, reducedMotion: true }, s)).toBeUndefined();
  expect(celebration(m, m)).toBeUndefined();
  const id = m.accountsById.starbucks.opportunities[0].id;
  m.setWon(id, true);
  const w = store.getState();
  expect(celebration(w, m)).toEqual({ account: "starbucks", win: true });
  w.setWon(id, false);
  expect(celebration(store.getState(), w)).toBeUndefined();
});
