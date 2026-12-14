import { isSellerPreview } from "@/data/profiles/preview";
import { create } from "zustand";
import type { Chore } from "@/domain/day";
import { letterText } from "@/domain/letter";
import { useRevenueStore } from "@/store/useRevenueStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";

/**
 * The email behind the letter. When this browser is signed in to Gmail
 * (/api/connect/gmail), a letter approved on its card is really sent, as long
 * as there is someone real to send it to: the person must be in the seller's
 * own CRM data, on that account, with an address. The demo's people are
 * invented and have none, so nothing can ever go out to them.
 */

const STATIC_BUILD = process.env.NEXT_PUBLIC_TERRITORY_STATIC === "1";

export const useMailStore = create<{ connected: boolean }>(() => ({ connected: false }));

export async function checkMail() {
  if (STATIC_BUILD || isSellerPreview()) return;
  try {
    const res = await fetch("/api/connect", { cache: "no-store" });
    const status = res.ok ? ((await res.json()) as { gmail?: { connected?: boolean } }) : null;
    useMailStore.setState({ connected: !!status?.gmail?.connected });
  } catch {
    // Offline: nothing is sent, which is what "not connected" means.
  }
}

/** The address a letter would really go to, or null when it stays on this page. */
export function realAddress(chore: Pick<Chore, "accountId" | "contact">): string | null {
  if (isSellerPreview() || !useMailStore.getState().connected) return null;
  const context = useRevenueStore.getState().byProfile[useTerritoryStore.getState().profile.id]?.accounts[chore.accountId];
  const name = chore.contact.name.trim().toLowerCase();
  const matches = context?.contacts.filter((c) => c.name.trim().toLowerCase() === name);
  return matches?.length === 1 ? matches[0].email || null : null;
}

/** Send what was approved, all at once. Says so only when something did not go. */
export async function sendApproved(chores: (Chore & { approvedAddress?: string | null })[]) {
  const from = useTerritoryStore.getState().viewerName;
  const letters = chores.flatMap((c) => {
    const to = realAddress(c);
    // A name match or login changing during review must never redirect a letter.
    if ("approvedAddress" in c && c.approvedAddress !== to) return [];
    return to ? [{ id: c.id, to, name: c.contact.name, subject: c.draft.subject, text: letterText(c.draft, c.contact.first, from) }] : [];
  });
  const changed = chores.filter((c) => c.approvedAddress && !letters.some((l) => l.id === c.id));
  if (changed.length) useTerritoryStore.getState().notify({
    kind: "warning", title: "Not sent", body: "A recipient or connection changed. Review the address again.",
  });
  if (!letters.length) return [];
  let sent: string[] = [];
  let signedOut = false;
  try {
    const res = await fetch("/api/mail", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ letters }), keepalive: true });
    signedOut = res.status === 401;
    const result = res.ok ? await res.json().catch(() => null) : null;
    if (Array.isArray(result?.sent)) sent = result.sent.filter((id: unknown) => typeof id === "string");
  } catch {
    // Counted below as not sent.
  }
  if (signedOut) useMailStore.setState({ connected: false });
  const missed = chores.filter((c) => letters.some((l) => l.id === c.id) && !sent.includes(c.id));
  if (!missed.length) return sent;
  const who = missed.map((c) => c.contact.first).join(", ");
  useTerritoryStore.setState((s) => ({
    notices: [...s.notices, { id: `mail:${missed.map((c) => c.id).join()}:${Date.now()}`, kind: "warning" as const, title: "Not sent", body: signedOut ? `Gmail needs you to sign in again. These did not go out: ${who}.` : `Gmail did not take the ${missed.length === 1 ? "letter" : "letters"} for ${who}.` }],
  }));
  return sent.filter((id) => letters.some((l) => l.id === id));
}
