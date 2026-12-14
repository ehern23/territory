import { JOURNAL_LIMIT, journalSchema } from "@/domain/history";
import { hashString } from "@/lib/random";
import { replayJournal, useTerritoryStore, type TerritoryState } from "./useTerritoryStore";

type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem">;

// Generated rosters may reuse position-based IDs. Never replay one company's
// edits onto another roster, even when both came from the same seller profile.
export function historyKey(s: TerritoryState) {
  const roster = s.accounts.map((a) => [a.id, a.name, a.opportunities.map((o) => [o.id, o.name]),
    a.businessUnits.flatMap((b) => b.teams.flatMap((t) => t.prospects.map((p) => [p.id, p.name])))]);
  return `territory.history.v1:${encodeURIComponent(s.profile.id)}:${hashString(JSON.stringify(roster))}`;
}

export function attachHistory(preview: boolean, storage: () => StoragePort = () => window.localStorage) {
  const store = useTerritoryStore;
  let key = "";
  let previous: string | null = null;
  let restoring = false;
  function warn(mode: "conflict" | "invalid" | "unavailable", body: string) {
    store.setState({ historyMode: mode });
    store.getState().notify({ kind: "warning", title: "Changes won’t be saved", body });
  }
  function load(s: TerritoryState) {
    if (preview) {
      store.setState({ historyMode: "preview" });
      return;
    }
    restoring = true;
    try {
      key = historyKey(s);
      previous = storage().getItem(key);
      if (previous === null) {
        store.setState({ historyMode: "local" });
        return;
      }
      try {
        const { entries } = journalSchema.parse(JSON.parse(previous));
        store.setState({ ...replayJournal(s, entries), historyMode: "local" });
      } catch {
        warn("invalid", "This history is incompatible. The original copy has been preserved.");
      }
    } catch {
      warn("unavailable", "Browser storage is unavailable. This session is temporary.");
    } finally {
      restoring = false;
    }
  }
  load(store.getState());
  return store.subscribe((s, prev) => {
    if (restoring || preview || s.demo.active) return;
    if (s.baseline !== prev.baseline) return load(s);
    if (prev.demo.active || s.journal === prev.journal || s.historyMode !== "local") return;
    try {
      const port = storage();
      if (port.getItem(key) !== previous) {
        warn("conflict", "Another tab changed this territory. Reload to see its saved history.");
        return;
      }
      if (s.journal.length > JOURNAL_LIMIT) {
        warn("unavailable", "This territory reached its 2,000-action limit. Earlier saved activity is intact.");
        return;
      }
      const encoded = s.journal.length
        ? JSON.stringify(journalSchema.parse({ version: 1, entries: s.journal })) : null;
      if (encoded === null) port.removeItem(key);
      else port.setItem(key, encoded);
      previous = encoded;
    } catch {
      warn("unavailable", "Couldn’t save in this browser. Earlier saved history is intact.");
    }
  });
}

export function requestDemoReset() {
  const s = useTerritoryStore.getState();
  if (s.journal.length && !window.confirm(`Reset ${s.profile.company}’s demo activity and wins in this browser? This cannot be undone.`)) return;
  s.resetDemo();
}
