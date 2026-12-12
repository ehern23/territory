"use client";

import { useIntelStore } from "@/store/useIntelStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useGuided } from "@/store/useGuideStore";

/**
 * One honest line on where the account signals come from: live web research
 * (Exa) or the built-in demo data. Shown under the territory summary and at the
 * top of an account's Intel tab.
 */
export function IntelStatus({ accountId }: { accountId?: string }) {
  const source = useIntelStore((s) => s.source);
  const note = useIntelStore((s) => s.note);
  const byAccount = useIntelStore((s) => s.byAccount);
  const demoActive = useGuided();
  const total = useTerritoryStore((s) => s.accounts.length);

  let tone: "live" | "busy" | "demo" = "demo";
  let text: string;
  if (demoActive) {
    text = "Guided demo · built-in demo signals";
  } else if (accountId) {
    const a = byAccount[accountId];
    if (a?.status === "live") {
      tone = "live";
      const t = a.fetchedAt ? new Date(a.fetchedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
      text = `Live · searched the web with Exa${t ? ` at ${t}` : ""}${a.cached ? " · cached for today" : ""}${a.partial ? " · one search failed" : ""}`;
    } else if (a?.status === "loading" || a?.status === "queued" || source === "checking") {
      tone = "busy";
      text = "Searching the web for live signals…";
    } else if (source === "static") {
      text = "Demo signals · this static preview has no server for live research";
    } else if (a?.status === "failed" && source === "live") {
      text = `Demo signals · live search failed for this account${a.error ? ` (${a.error})` : ""}`;
    } else {
      text = `Demo signals · ${note ?? "live intelligence is off"}`;
    }
  } else {
    const live = Object.values(byAccount).filter((a) => a.status === "live").length;
    const busy = Object.values(byAccount).filter((a) => a.status === "loading" || a.status === "queued").length;
    if (source === "live" && live > 0) {
      tone = busy ? "busy" : "live";
      text = `Live signals for ${live} of ${total} accounts via Exa${busy ? ` · ${busy} loading` : ""}`;
    } else if (source === "checking") {
      tone = "busy";
      text = "Checking the web for live signals…";
    } else if (source === "static") {
      text = "Demo signals · static preview";
    } else {
      text = `Demo signals · ${note ?? "live intelligence is off"}`;
    }
  }

  const color = tone === "live" ? "#8fd3ff" : tone === "busy" ? "var(--color-paper-60)" : "var(--color-paper-40)";
  return (
    <p className="flex items-center gap-2 text-[11px] leading-snug" style={{ color }} role="status" aria-live="polite">
      <span
        aria-hidden
        className={`dot shrink-0 ${tone === "busy" ? "animate-pulse" : ""}`}
        style={{ width: 6, height: 6, background: tone === "demo" ? "transparent" : color, border: tone === "demo" ? `1px solid ${color}` : undefined }}
      />
      <span className="min-w-0">{text}</span>
    </p>
  );
}
