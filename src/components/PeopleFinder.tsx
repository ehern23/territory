"use client";

import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useGuided } from "@/store/useGuideStore";
import { usePeopleStore } from "@/store/usePeopleStore";
import type { AccountView } from "@/store/selectors";
import { addLead, findPeople } from "@/intel/people";

/**
 * Prospecting on the account: search the web (Exa people search) for the
 * people who match the seller's buyer personas, then put them on the map.
 */
export function PeopleFinder({ view }: { view: AccountView }) {
  const accountId = view.account.id;
  const search = usePeopleStore((s) => s.searches[accountId]);
  const personas = useTerritoryStore((s) => s.profile.personas);
  const prospectsById = useTerritoryStore((s) => s.prospectsById);
  const selectProspect = useTerritoryStore((s) => s.selectProspect);
  const demoActive = useGuided();
  if (demoActive) return null;
  const onMap = (leadId: string) => prospectsById[`${accountId}.web.${leadId}`];

  return (
    <section className="flex flex-col gap-2.5 pt-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="eyebrow">Find the real people · Exa</span>
        {search?.status === "done" && <span className="text-[11px] text-paper-40">{search.leads.length} found</span>}
      </div>
      <p className="text-[11.5px] text-paper-40 leading-relaxed">
        Searches public LinkedIn profiles for {personas.slice(0, 3).join(", ")}
        {personas.length > 3 ? " and more" : ""} at {view.account.name}, and keeps people whose headline names it as their current employer. Names,
        titles and profile links only: no emails or phone numbers.
      </p>
      {(!search || search.status === "failed") && (
        <button type="button" className="btn self-start" onClick={() => void findPeople(accountId)}>
          {search?.status === "failed" ? "Try again" : `Find people at ${view.account.name}`}
        </button>
      )}
      {search?.status === "loading" && (
        <p className="text-[12px] text-paper-60 flex items-center gap-2" role="status">
          <span className="dot animate-pulse" style={{ width: 6, height: 6, background: "var(--color-paper-60)" }} aria-hidden />
          Searching profiles…
        </p>
      )}
      {(search?.status === "failed" || search?.status === "unavailable") && <p className="text-[11.5px] text-paper-40">{search.error}</p>}
      {search?.status === "done" && search.leads.length === 0 && <p className="text-[12px] text-paper-40">No current employees found for these titles.</p>}
      {search?.status === "done" && search.leads.length > 0 && (
        <ul className="flex flex-col gap-2">
          {search.leads.map((l) => {
            const added = onMap(l.id);
            return (
              <li key={l.id} className="surface-quiet p-3 flex flex-col gap-1">
                <div className="flex items-start justify-between gap-2">
                  <a href={l.url} target="_blank" rel="noreferrer" className="text-[12.5px] font-medium leading-snug hover:underline">
                    {l.name}
                  </a>
                  <span className="tag tag-live shrink-0">{l.persona}</span>
                </div>
                <p className="text-[12px] text-paper-60 leading-snug line-clamp-2">{l.headline}</p>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="text-[11px] text-paper-40 truncate">
                    {l.location ?? "Location not listed"} ·{" "}
                    <a href={l.url} target="_blank" rel="noreferrer" className="underline decoration-paper-20 hover:text-paper">
                      LinkedIn
                    </a>
                  </span>
                  {added ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => selectProspect(added.id)}>
                      On the map →
                    </button>
                  ) : (
                    <button type="button" className="btn btn-sm" onClick={() => addLead(accountId, l)}>
                      Add to map
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
