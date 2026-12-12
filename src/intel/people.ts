import { useTerritoryStore } from "@/store/useTerritoryStore";
import { usePeopleStore } from "@/store/usePeopleStore";
import { leadToProspect, type PersonLead } from "@/domain/prospecting";

const STATIC_BUILD = process.env.NEXT_PUBLIC_TERRITORY_STATIC === "1";

/** Search the web for the people behind an account's buying committee (the seller's personas). */
export async function findPeople(accountId: string) {
  const t = useTerritoryStore.getState();
  const account = t.accountsById[accountId];
  const people = usePeopleStore.getState();
  if (!account) return;
  if (STATIC_BUILD) {
    people.setSearch(accountId, { status: "unavailable", leads: [], error: "This static preview has no server for people search." });
    return;
  }
  people.setSearch(accountId, { status: "loading", leads: [] });
  try {
    const res = await fetch("/api/prospects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        account: { id: account.id, name: account.name, units: account.businessUnits.slice(0, 12).map((u) => ({ id: u.id, name: u.name, shortName: u.shortName })) },
        personas: t.profile.personas.slice(0, 5),
      }),
      signal: AbortSignal.timeout(55_000),
    });
    const data = (await res.json().catch(() => null)) as { leads?: PersonLead[]; fetchedAt?: string; error?: string } | null;
    if (res.status === 501 || res.status === 404 || res.status === 405) {
      people.setSearch(accountId, { status: "unavailable", leads: [], error: data?.error ?? "People search is switched off in this demo." });
    } else if (!res.ok || !data?.leads) {
      people.setSearch(accountId, { status: "failed", leads: [], error: data?.error ?? `Error ${res.status}` });
    } else {
      usePeopleStore.getState().setSearch(accountId, { status: "done", leads: data.leads, fetchedAt: data.fetchedAt });
    }
  } catch {
    usePeopleStore.getState().setSearch(accountId, { status: "failed", leads: [], error: "Network error" });
  }
}

/** Put a found person on the map and remember them for this seller. */
export function addLead(accountId: string, lead: PersonLead): string | null {
  const t = useTerritoryStore.getState();
  const account = t.accountsById[accountId];
  if (!account) return null;
  const units = account.businessUnits.map((u) => t.businessUnitsById[u.id] ?? u);
  const p = leadToProspect(lead, accountId, units);
  if (!p) return null;
  t.addProspect(p);
  usePeopleStore.getState().track(t.profile.id, p);
  return p.id;
}

/** Restore remembered people after a reload, a reset or a change of seller. */
export function restoreTrackedPeople() {
  const t = useTerritoryStore.getState();
  // The guided demo tells a fixed story on the demo data alone.
  if (t.demo.active) return;
  for (const p of usePeopleStore.getState().tracked[t.profile.id] ?? []) {
    if (!t.prospectsById[p.id] && t.accountsById[p.accountId]) useTerritoryStore.getState().addProspect(p, { silent: true });
  }
}
