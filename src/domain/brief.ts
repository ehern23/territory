import { z } from "zod";
import { localDate } from "./history";
import type { AccountView } from "@/store/selectors";

export const fact = z
  .object({
    id: z.string().min(1).max(120),
    accountId: z.string(),
    company: z.string(),
    source: z.enum(["Calendar", "Slack", "Gong", "Salesforce"]),
    updated: z.iso.datetime({ offset: true }),
    title: z.string().trim().min(1).max(320),
    when: z.iso.date().optional(),
    owner: z.string().max(80).optional(),
    status: z.enum(["open", "done", "cancelled", "confirmed", "tentative"]).optional(),
    link: z.url({ protocol: /^https$/ }).optional(),
  })
  .refine((r) => r.source !== "Calendar" || !!r.when, "A meeting needs a date");
export type Fact = z.infer<typeof fact>;
export const packet = z.array(fact).max(200);
export function examples(account: AccountView["account"], now = new Date()): Fact[] {
  const at = (days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12);
  const common = { company: account.name, accountId: account.id };
  return [
    {
      ...common,
      id: "01",
      source: "Gong",
      title: "The buyer asked for a cost comparison before the technical review.",
      updated: at(-4).toISOString(),
    },
    {
      ...common,
      id: "02",
      source: "Slack",
      title: "Send the cost comparison",
      owner: "Alex Chen",
      status: "open",
      when: localDate(at(1)),
      updated: at(-3).toISOString(),
    },
    {
      ...common,
      id: "03",
      source: "Calendar",
      title: "Technical review",
      status: "confirmed",
      when: localDate(at(3)),
      updated: at(-1).toISOString(),
    },
    {
      ...common,
      id: "04",
      source: "Salesforce",
      title: "Account owner",
      owner: "Sam Patel",
      updated: at(-6).toISOString(),
    },
  ];
}

// Reconcile before filtering cancellations. A stale copy must never revive a promise.
export function reconcile(rows: Fact[], account: { id: string; name: string }, now: number) {
  const latest = new Map<string, Fact>(),
    conflicts = new Set<string>();
  let rejected = 0;
  for (const r of rows) {
    if (
      r.accountId !== account.id ||
      r.company.trim().toLowerCase() !== account.name.trim().toLowerCase() ||
      Date.parse(r.updated) > now
    ) {
      rejected++;
      continue;
    }
    const key = r.source + "|" + r.id,
      old = latest.get(key);
    if (!old || Date.parse(old.updated) < Date.parse(r.updated)) {
      latest.set(key, r);
      conflicts.delete(key);
    } else if (Date.parse(old.updated) === Date.parse(r.updated) && JSON.stringify(old) !== JSON.stringify(r))
      conflicts.add(key);
  }
  const today = localDate(new Date(now));
  const valid = [...latest]
    .filter(([k]) => !conflicts.has(k))
    .map(([, v]) => v)
    .sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
  const byDue = (a: Fact, b: Fact) => (a.when ?? "9999").localeCompare(b.when ?? "9999");
  return {
    rejected,
    conflicts: conflicts.size,
    valid,
    meeting: valid
      .filter((r) => r.source === "Calendar" && r.status === "confirmed" && r.when! >= today)
      .sort(byDue)[0] as Fact | undefined,
    promise: valid.filter((r) => r.source === "Slack" && r.status === "open").sort(byDue)[0] as Fact | undefined,
    owner: valid.find((r) => r.source === "Salesforce")?.owner,
    call: valid.find((r) => r.source === "Gong"),
  };
}

export function planBrief(view: AccountView, rows: Fact[], ignored: string[], now: number) {
  const data = reconcile(rows, view.account, now),
    today = localDate(new Date(now));
  const active = data.valid.filter((r) => !ignored.includes(r.source + "|" + r.id));
  const { call, promise, meeting, owner } = reconcile(active, view.account, now);
  const event = view.units
    .flatMap((u) => u.prospects)
    .filter((p) => p.relationshipStatus === "meeting" && p.meetingDate && p.meetingDate >= today)
    .sort((a, b) => a.meetingDate!.localeCompare(b.meetingDate!))[0];
  const signal = view.signals
    .filter(
      (s) =>
        s.accountId === view.account.id &&
        s.evidenceType === "live" &&
        s.sourceUrl?.startsWith("https://") &&
        s.strength !== "weak" &&
        Date.parse(s.date) <= now &&
        now - Date.parse(s.date) <= 21 * 86400000 &&
        !ignored.includes("Exa|" + s.id),
    )
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  const review = view.next.activity === "review-handoff" || view.next.activity === "review-meeting";
  const action = data.conflicts
    ? "Resolve conflicting records"
    : promise
      ? promise.owner
        ? "Check delivery with " + promise.owner
        : "Assign an owner for the follow-up"
      : meeting
        ? "Prepare for " + meeting.title
        : review
          ? view.next.title
          : signal
            ? "Verify the announcement with your contact"
            : view.next.trigger
              ? "Review the account history"
              : view.next.title;
  const reason = data.conflicts
    ? "Two versions have the same timestamp. Check the originals before acting."
    : promise
      ? promise.title + (promise.when ? " · due " + promise.when : " · no deadline")
      : meeting
        ? meeting.when!
        : review
          ? view.next.reason
          : signal
            ? signal.title
            : view.next.trigger
              ? "No accepted, current public source supports this suggestion."
              : view.next.reason;
  return { ...data, meeting, promise, call, owner, event, signal, action, reason };
}
