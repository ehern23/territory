import { z } from "zod";

// A journal stores intent, never a snapshot of people, messages, CRM data or UI state.
// Reference only the built-in roster of the territory that created the event.
export const JOURNAL_LIMIT = 2000;
const ref = z.string().min(1).max(256);
const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("status"), person: ref, status: z.enum(["unworked", "researched", "contacted", "engaged", "meeting", "disqualified"]) }),
  z.object({ type: z.literal("touch"), person: ref }),
  z.object({ type: z.literal("follow-up"), account: ref }),
  z.object({ type: z.literal("wake"), unit: ref }),
  z.object({ type: z.literal("skip"), account: ref, days: z.int().positive().max(36500) }),
  z.object({ type: z.literal("win"), opportunity: ref, amount: z.int().positive() }),
  z.object({ type: z.literal("reopen"), opportunity: ref }),
]);
const entry = z.object({ id: ref, at: z.int().positive().max(8640000000000000), action });
export const journalSchema = z.object({
  version: z.literal(1),
  entries: z.array(entry).max(JOURNAL_LIMIT).refine((items) => new Set(items.map((i) => i.id)).size === items.length),
});
export type JournalEntry = z.infer<typeof entry>;
export type SellerAction = z.infer<typeof action>;
export type Booking = { at: number; amount: number; accountId: string; eventId: string; skippedDays?: number };
export type Bookings = Readonly<Record<string, Booking>>;

/** The seller's own calendar day. */
export function localDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const meetingFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" });

export function meetingDay(date: string) {
  const d = new Date(date + "T12:00:00");
  return Number.isFinite(d.getTime()) ? meetingFormat.format(d) : date;
}

export function daysElapsed(from: number, to: number) {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.max(0, (day(new Date(to)) - day(new Date(from))) / 86_400_000);
}

/** Only a current booking can count toward recency. Reopens remove its credit. */
export function sinceWin(bookings: Bookings, accountId: string, now: number) {
  let age = Infinity;
  for (const win of Object.values(bookings)) {
    if (win.accountId === accountId) age = Math.min(age, daysElapsed(win.at, now) + (win.skippedDays ?? 0));
  }
  return age;
}
