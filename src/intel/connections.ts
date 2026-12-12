import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useRevenueStore } from "@/store/useRevenueStore";
import { importCsv, type ContextSource, type ImportResult } from "@/domain/revenueContext";

/** What this deployment supports and this browser has connected (never keys). */
export interface ConnectStatus {
  exa: { configured: boolean };
  salesforce: { configured: boolean; connected: boolean };
  gmail: { configured: boolean; connected: boolean };
  anthropic: { configured: boolean };
}

const STATIC_BUILD = process.env.NEXT_PUBLIC_TERRITORY_STATIC === "1";

export async function fetchConnectStatus(): Promise<ConnectStatus | null> {
  if (STATIC_BUILD) return null;
  try {
    const res = await fetch("/api/connect", { cache: "no-store" });
    return res.ok ? ((await res.json()) as ConnectStatus) : null;
  } catch {
    return null;
  }
}

/** Import a report exported from a CRM or call recorder. Parsed in the browser; nothing is uploaded. */
export async function importReport(file: File, source: ContextSource): Promise<ImportResult | { error: string }> {
  if (file.size > 8_000_000) return { error: "That file is larger than 8 MB. Export only the territory's accounts." };
  const text = await file.text();
  const t = useTerritoryStore.getState();
  const result = importCsv(text, t.accounts.map((a) => ({ id: a.id, name: a.name })), source);
  if ("error" in result) return result;
  useRevenueStore.getState().apply(t.profile.id, source, result);
  return result;
}

/** Pull last activity, contacts and open opportunities for the territory from the connected Salesforce org. */
export async function syncSalesforce(): Promise<{ matched: number } | { error: string; reconnect?: boolean }> {
  const t = useTerritoryStore.getState();
  try {
    const res = await fetch("/api/crm/salesforce", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accounts: t.accounts.map((a) => ({ id: a.id, name: a.name })) }),
    });
    const data = (await res.json().catch(() => null)) as { accounts?: ImportResult["matched"]; error?: string } | null;
    if (!res.ok || !data?.accounts) return { error: data?.error ?? `Error ${res.status}`, reconnect: res.status === 401 };
    useRevenueStore.getState().apply(t.profile.id, "salesforce", { kind: "accounts", matched: data.accounts, unmatched: [], rows: Object.keys(data.accounts).length });
    return { matched: Object.keys(data.accounts).length };
  } catch {
    return { error: "Network error" };
  }
}

export async function disconnectSalesforce() {
  await fetch("/api/crm/salesforce", { method: "DELETE" }).catch(() => null);
  useRevenueStore.getState().clear(useTerritoryStore.getState().profile.id, "salesforce");
}
