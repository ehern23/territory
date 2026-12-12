"use client";

import { isSellerPreview } from "@/data/profiles/preview";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { create } from "zustand";
import { useLiquidGlass } from "./glass/Glass";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useIntelStore } from "@/store/useIntelStore";
import { useRevenueStore } from "@/store/useRevenueStore";
import { disconnectSalesforce, fetchConnectStatus, importReport, syncSalesforce, type ConnectStatus } from "@/intel/connections";
import type { ContextSource } from "@/domain/revenueContext";
import { IntelStatus } from "./IntelStatus";

/** Whether the Connections panel is open (the top bar opens it; returning from a Salesforce sign-in reopens it). */
export const useConnectionsUi = create<{ open: boolean; setOpen: (v: boolean) => void }>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

const SOURCE_NAME: Record<ContextSource, string> = { salesforce: "Salesforce", hubspot: "HubSpot", gong: "Gong", csv: "Report" };

/**
 * Where Territory gets its context: the open web (Exa) for what each account
 * is doing, and the seller's own tools (CRM, call recorder) for what they have
 * done with it. Reports are read in the browser and kept in this browser.
 */
export function Connections() {
  const open = useConnectionsUi((s) => s.open);
  const setOpen = useConnectionsUi((s) => s.setOpen);
  const ref = useRef<HTMLDivElement>(null);
  useLiquidGlass(ref, { radius: 22, strength: 48, blur: 9, saturate: 1.5, enabled: open });
  const [status, setStatus] = useState<ConnectStatus | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Back from a Salesforce sign-in: reopen, say how it went, and sync straight away.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("connections");
    if (!q || isSellerPreview()) return;
    setOpen(true);
    const url = new URL(window.location.href);
    url.searchParams.delete("connections");
    window.history.replaceState(null, "", url);
    if (q === "salesforce-connected") {
      setMessage("Salesforce connected. Syncing…");
      void syncSalesforce().then((r) => setMessage("error" in r ? `Sync failed: ${r.error}` : `Salesforce synced: ${r.matched} accounts matched.`));
    } else if (q === "salesforce-failed") setMessage("Salesforce sign-in didn't complete. Try again.");
  }, [setOpen]);

  useEffect(() => {
    if (open && !isSellerPreview()) void fetchConnectStatus().then(setStatus);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="connections"
          className="absolute inset-0 z-50 flex items-start justify-center pt-[72px] px-4 pointer-events-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div
            ref={ref}
            className="glass glass-strong pointer-events-auto w-[min(560px,100%)] max-h-[calc(100dvh-96px)] overflow-y-auto p-5 flex flex-col gap-5"
            data-over="foot side"
            role="dialog"
            aria-label="Connections"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="eyebrow">Connections</span>
                <p className="text-[12.5px] text-paper-60 mt-1 leading-relaxed">
                  The web says what each account is doing. Your own tools say what you have done with it. Together they set recency, health and the next
                  best action.
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm -mr-2" onClick={() => setOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            {isSellerPreview() ? (
              <p className="surface-quiet p-3 text-[13px]">
                This shared preview uses sample accounts. <a href="/" className="underline">Open your own territory</a> to manage connections.
              </p>
            ) : <>
            {message && <p className="text-[12px] text-paper-80 surface-quiet px-3 py-2">{message}</p>}
            <ExaSection configured={status?.exa.configured} />
            <SalesforceSection status={status} onMessage={setMessage} />
            <ImportRow
              name="HubSpot"
              source="hubspot"
              body="Export companies, contacts or deals (Reports → Export as CSV), with the company name, then import the file here."
              onMessage={setMessage}
            />
            <ImportRow
              name="Gong"
              source="gong"
              body="Export calls (Calls → Export) with the call title, date, company and participants. Recent calls count as touches and appear in each account's activity."
              onMessage={setMessage}
            />
            <ImportRow
              name="Outreach, Salesloft or any other tool"
              source="csv"
              body="Any CSV with an account or company column, plus a last-activity date, contacts or opportunities, adds context the same way."
              onMessage={setMessage}
            />
            <ImportLog />
            <p className="text-[11.5px] text-paper-60">
              Try it with fictional samples:{" "}
              <a className="underline decoration-paper-20 hover:text-paper" href="/samples/salesforce-contacts-sample.csv" download>
                Salesforce contacts
              </a>{" "}
              ·{" "}
              <a className="underline decoration-paper-20 hover:text-paper" href="/samples/gong-calls-sample.csv" download>
                Gong calls
              </a>
              .
            </p>
            <p className="text-[11px] text-paper-40 leading-relaxed">
              Imported files are read in your browser and kept only in this browser. A Salesforce session stays in a sealed, httpOnly cookie, and the sync is
              read-only.
            </p>
            </>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Section({ title, state, children }: { title: string; state: { label: string; tone: "on" | "off" | "busy" }; children: React.ReactNode }) {
  const color = state.tone === "on" ? "#8fd3ff" : state.tone === "busy" ? "var(--color-paper-60)" : "var(--color-paper-40)";
  return (
    <section className="flex flex-col gap-2 pb-4 border-b border-line last:border-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13.5px] font-medium">{title}</span>
        <span className="tag" style={{ color }}>
          {state.label}
        </span>
      </div>
      {children}
    </section>
  );
}

function ExaSection({ configured }: { configured?: boolean }) {
  const byAccount = useIntelStore((s) => s.byAccount);
  const refresh = useIntelStore((s) => s.refresh);
  const accounts = useTerritoryStore((s) => s.accounts);
  const busy = Object.values(byAccount).some((a) => a.status === "loading" || a.status === "queued");
  const state = configured === undefined ? { label: "Checking", tone: "busy" as const } : configured ? { label: "Live", tone: "on" as const } : { label: "Not set up", tone: "off" as const };
  return (
    <Section title="Live web intelligence · Exa" state={state}>
      <p className="text-[12px] text-paper-60 leading-relaxed">
        Searches news, careers pages and leaders&apos; public LinkedIn posts for every account, every day. In each account, <em>Find the real people</em> on the
        Organization tab searches public profiles for your buyer personas. X/Twitter is out of reach.
      </p>
      <IntelStatus />
      {configured === false && (
        <p className="text-[11.5px] text-paper-40">Add EXA_API_KEY to the server&apos;s environment (Vercel → Settings → Environment Variables) and redeploy.</p>
      )}
      {configured && (
        <>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11.5px]">
            {accounts.map((a) => {
              const i = byAccount[a.id];
              const t = i?.fetchedAt ? new Date(i.fetchedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
              const text =
                i?.status === "live"
                  ? `${i.signals.length} signal${i.signals.length === 1 ? "" : "s"} · ${t}${i.cached ? " (cached)" : ""}`
                  : i?.status === "failed"
                    ? `failed${i.error ? `: ${i.error}` : ""}`
                    : i?.status ?? "waiting";
              return (
                <li key={a.id} className="flex justify-between gap-2 min-w-0">
                  <span className="truncate text-paper-80">{a.name}</span>
                  <span className={`shrink-0 ${i?.status === "failed" ? "text-[var(--color-risk)]" : "text-paper-40"}`}>{text}</span>
                </li>
              );
            })}
          </ul>
          <button type="button" className="btn btn-sm self-start" disabled={busy} onClick={refresh}>
            {busy ? "Searching…" : "Refresh live signals"}
          </button>
        </>
      )}
    </Section>
  );
}

function SalesforceSection({ status, onMessage }: { status: ConnectStatus | null; onMessage: (m: string) => void }) {
  const sf = status?.salesforce;
  const [syncing, setSyncing] = useState(false);
  const state = !status
    ? { label: "Checking", tone: "busy" as const }
    : sf?.connected
      ? { label: "Connected", tone: "on" as const }
      : sf?.configured
        ? { label: "Ready to connect", tone: "off" as const }
        : { label: "Report import", tone: "off" as const };
  return (
    <Section title="Salesforce" state={state}>
      <p className="text-[12px] text-paper-60 leading-relaxed">
        Last activity and account owner, contacts, and open opportunities for the territory&apos;s accounts. The real last touch replaces the demo recency.
      </p>
      <div className="flex flex-wrap gap-2">
        {sf?.configured && !sf.connected && (
          <a className="btn btn-sm btn-primary" href="/api/connect/salesforce">
            Connect Salesforce
          </a>
        )}
        {sf?.connected && (
          <>
            <button
              type="button"
              className="btn btn-sm"
              disabled={syncing}
              onClick={async () => {
                setSyncing(true);
                const r = await syncSalesforce();
                setSyncing(false);
                onMessage("error" in r ? `Sync failed: ${r.error}${r.reconnect ? " Connect again." : ""}` : `Salesforce synced: ${r.matched} accounts matched.`);
              }}
            >
              {syncing ? "Syncing…" : "Sync now"}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => void disconnectSalesforce().then(() => onMessage("Salesforce disconnected."))}>
              Disconnect
            </button>
          </>
        )}
        <FileButton source="salesforce" label="Import a report (CSV)" onMessage={onMessage} />
      </div>
      {status && !sf?.configured && (
        <p className="text-[11.5px] text-paper-40 leading-relaxed">
          Direct sync needs a one-time admin setup: a Salesforce Connected App, with SALESFORCE_CLIENT_ID and SALESFORCE_CLIENT_SECRET on the server. Until
          then, export an Accounts, Contacts or Opportunities report as CSV and import it.
        </p>
      )}
    </Section>
  );
}

function ImportRow({ name, source, body, onMessage }: { name: string; source: ContextSource; body: string; onMessage: (m: string) => void }) {
  const profileId = useTerritoryStore((s) => s.profile.id);
  const log = useRevenueStore((s) => s.byProfile[profileId]?.log);
  const last = [...(log ?? [])].reverse().find((l) => l.source === source);
  return (
    <Section title={name} state={last ? { label: "Imported", tone: "on" } : { label: "Report import", tone: "off" }}>
      <p className="text-[12px] text-paper-60 leading-relaxed">{body}</p>
      <FileButton source={source} label="Import a file (CSV)" onMessage={onMessage} />
    </Section>
  );
}

function FileButton({ source, label, onMessage }: { source: ContextSource; label: string; onMessage: (m: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn btn-sm self-start" onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const r = await importReport(file, source);
          if ("error" in r) onMessage(r.error);
          else {
            const n = Object.keys(r.matched).length;
            onMessage(
              `${SOURCE_NAME[source]} ${r.kind}: ${r.rows} rows, ${n} account${n === 1 ? "" : "s"} matched${r.unmatched.length ? `. Not in this territory: ${r.unmatched.slice(0, 4).join(", ")}${r.unmatched.length > 4 ? "…" : ""}` : ""}.`,
            );
          }
        }}
      />
    </>
  );
}

function ImportLog() {
  const profileId = useTerritoryStore((s) => s.profile.id);
  const ctx = useRevenueStore((s) => s.byProfile[profileId]);
  const clear = useRevenueStore((s) => s.clear);
  if (!ctx || ctx.log.length === 0) return null;
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="eyebrow">Context in use</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => clear(profileId)}>
          Clear all
        </button>
      </div>
      <p className="text-[12px] text-paper-60">{Object.keys(ctx.accounts).length} accounts have context from your tools.</p>
      <ul className="flex flex-col gap-0.5 text-[11.5px] text-paper-40">
        {[...ctx.log].reverse().map((l) => (
          <li key={l.at}>
            {SOURCE_NAME[l.source]} {l.kind} · {l.matched} matched · {new Date(l.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
          </li>
        ))}
      </ul>
    </section>
  );
}
