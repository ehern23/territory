"use client";
import { useState, useEffect, type ReactNode } from "react";
import { z } from "zod";
import { planBrief, verdict, subsequentOutcome, type Verdict, examples, packet, type Fact } from "@/domain/brief";
import { localDate } from "@/domain/history";
import { useIntelStore } from "@/store/useIntelStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { isSellerPreview } from "@/data/profiles/preview";
import type { AccountView } from "@/store/selectors";

const schema = z.object({
  rows: packet,
  example: z.boolean(),
  ignored: z.array(z.string()).max(250),
  feedback: z.array(verdict).max(30).default([]),
});
const empty: z.infer<typeof schema> = { rows: [], feedback: [], ignored: [], example: false };
const memory = new Map<string, typeof empty>();

export function MorningBrief({ view, children }: { view: AccountView; children: ReactNode }) {
  const profile = useTerritoryStore((s) => s.profile.id);
  const preview = isSellerPreview();
  const key = JSON.stringify([profile, view.account.id, view.account.name]);
  return (
    <Brief key={key} id={"territory.brief.v1:" + key} view={view} preview={preview}>
      {children}
    </Brief>
  );
}
function Brief({
  id,
  view,
  children,
  preview,
}: {
  id: string;
  view: AccountView;
  children: ReactNode;
  preview: boolean;
}) {
  const web = useIntelStore((s) => s.source);
  const status = useIntelStore((s) => s.byAccount[view.account.id]?.status);
  const [note, setNote] = useState("");
  const [record, setRecord] = useState(() => {
    if (preview) return memory.get(id) ?? empty;
    try {
      return schema.parse(JSON.parse(localStorage.getItem(id) ?? "null"));
    } catch {
      return memory.get(id) ?? empty;
    }
  });
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);
  function save(next: typeof record) {
    memory.set(id, next);
    setRecord(next);
    setNote(preview ? "Sample session only." : "Saved in this browser.");
    if (!preview)
      try {
        if (!next.rows.length && !next.ignored.length && !next.feedback.length) localStorage.removeItem(id);
        else localStorage.setItem(id, JSON.stringify(next));
      } catch {
        setNote("Storage unavailable. Changes last for this visit.");
      }
  }
  const b = planBrief(view, record.rows, record.ignored, now);
  const journal = useTerritoryStore((s) => s.journal);
  const current = record.feedback[0];
  function rate(decision: Verdict["decision"]) {
    const v: Verdict = { decision, kind: b.kind, at: Date.now() };
    const ignored =
      decision === "irrelevant" && b.kind === "signal" && b.signal
        ? [...record.ignored, "Exa|" + b.signal.id].slice(-250)
        : record.ignored;
    setNow(v.at);
    save({ ...record, ignored, feedback: [v, ...record.feedback].slice(0, 30) });
  }
  const { lastActivity, crm, next } = view;
  const call = crm?.calls.find((c) => c.date.slice(0, 10) <= localDate());
  function line(label: string, text: string, source: string, link?: string, ref?: string) {
    return (
      <div className="grid gap-1 min-w-0">
        <div className="flex justify-between items-center">
          <span className="eyebrow">{label}</span>
          {ref && (
            <button
              className="text-[11px] text-paper-60 underline"
              aria-label={"Exclude " + label + " from brief"}
              onClick={() => save({ ...record, ignored: [...record.ignored, ref].slice(-250) })}
            >
              Exclude
            </button>
          )}
        </div>
        <p className="text-[13px] leading-snug [overflow-wrap:anywhere]">{text}</p>
        <span className="text-[11.5px] text-paper-60">
          {link?.startsWith("https://") ? (
            <a target="_blank" rel="noreferrer" className="underline" href={link}>
              {source} ↗
            </a>
          ) : (
            source
          )}
        </span>
      </div>
    );
  }
  function item(label: string, f: Fact) {
    return line(
      label,
      [f.title, f.owner, f.when].filter(Boolean).join(" · "),
      [record.example ? "Demo" : "Import", f.source, f.updated.slice(0, 10)].join(" · "),
      f.link,
      f.source + "|" + f.id,
    );
  }
  return (
    <section className="surface-quiet p-4 flex flex-col gap-2.5" style={{ borderColor: "rgba(233,199,123,0.28)" }}>
      <div className="eyebrow" style={{ color: "var(--color-accent)" }}>
        Morning brief{record.example ? " · example" : ""}
      </div>
      <h3 className="text-[15px] font-semibold leading-snug">{b.action}</h3>
      <p className="text-[12.5px] text-paper-80 leading-relaxed">{b.reason}</p>
      {b.action === next.title && b.reason === next.reason && children}
      <details className="brief-details">
        <summary className="text-[13px] cursor-pointer py-1">Evidence &amp; next steps</summary>
        <div className="flex flex-col gap-3.5 pt-3">
          {b.disputed.map((f, i) => (
            <div key={i}>
              {line(
                "Conflicting " + f.source,
                [f.title, f.status, f.owner, f.when].filter(Boolean).join(" · "),
                f.updated,
                f.link,
              )}
            </div>
          ))}
          <div className="flex flex-col gap-1.5 text-xs">
            <span className="eyebrow">Was this suggestion useful?</span>
            <div className="flex flex-wrap gap-1">
              {(["useful", "later", "irrelevant"] as const).map((d, i) => (
                <button key={d} className="btn btn-sm" type="button" onClick={() => rate(d)}>
                  {["Useful", "Later", "Irrelevant"][i]}
                </button>
              ))}
            </div>
            {b.kind === "signal" && (
              <p className="text-paper-60">Irrelevant hides this public signal from the brief.</p>
            )}
            {current && (
              <details>
                <summary className="cursor-pointer text-paper-80">
                  Last rating · {current.decision} · {subsequentOutcome(current, view.account, journal, now)}
                </summary>
                <p className="text-paper-60 py-2">
                  Activity in the following seven days. A later win can have many causes.
                </p>
                {record.feedback.map((v, i) => (
                  <p key={i} className="pb-1">
                    {localDate(new Date(v.at))} · {v.kind} · {v.decision} ·{" "}
                    {subsequentOutcome(v, view.account, journal, now)}
                  </p>
                ))}
                <button type="button" className="underline" onClick={() => save({ ...record, feedback: [] })}>
                  Clear ratings
                </button>
              </details>
            )}
          </div>
          {b.call
            ? item("Last conversation", b.call)
            : call
              ? line("Last call", call.title, "Imported · " + call.date, call.url)
              : lastActivity
                ? line(
                    "Latest activity",
                    lastActivity.message,
                    "Demo activity · " + localDate(new Date(lastActivity.timestamp)),
                  )
                : line("Conversation", "No conversation on file", "History unavailable")}
          {b.meeting
            ? item("Next meeting", b.meeting)
            : !record.rows.length && b.event
              ? line("Next meeting", b.event.name, "Demo calendar · " + b.event.meetingDate)
              : line(
                  "Next meeting",
                  "No confirmed date",
                  record.rows.length ? "Imported records" : "Calendar disconnected",
                )}
          {b.promise
            ? item("Outstanding promise", b.promise)
            : line(
                "Outstanding promise",
                "None recorded",
                record.rows.length ? "Imported records" : "No follow-up feed",
              )}
          {b.owner
            ? item(
                "Account owner",
                b.active.find((f) => f.source === "Salesforce" && f.owner === b.owner)!,
              )
            : line(
                "Account owner",
                crm?.owner ?? "Unassigned",
                crm?.owner ? "Imported CRM · date unavailable" : "No owner record",
              )}
          {b.signal
            ? line(
                "Public signal",
                b.signal.title,
                "Exa · " + b.signal.date.slice(0, 10),
                b.signal.sourceUrl,
                "Exa|" + b.signal.id,
              )
            : line(
                "Public research",
                web === "live" && status === "live" ? "No recent accepted evidence" : "Research unavailable",
                "Only sourced signals from the last 21 days qualify",
              )}
          <div className="flex flex-wrap gap-2">
            {!record.rows.length && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => save({ ...record, rows: examples(view.account), example: true })}
              >
                Load example
              </button>
            )}
            {!!record.rows.length && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => save({ ...empty, feedback: record.feedback })}
              >
                Clear brief data
              </button>
            )}
            {!!record.ignored.length && (
              <button className="btn btn-sm" onClick={() => save({ ...record, ignored: [] })}>
                Restore excluded ({record.ignored.length})
              </button>
            )}
            <label className="btn btn-sm cursor-pointer relative overflow-hidden focus-within:outline">
              Import JSON
              <input
                className="absolute inset-0 opacity-0"
                type="file"
                accept=".json"
                aria-label="Import brief JSON"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    if (f.size > 300000) throw Error();
                    const rows = packet.parse(JSON.parse(await f.text()));
                    if (!rows.length || planBrief(view, rows, [], Date.now()).rejected) throw Error();
                    save({ rows, ignored: [], example: false, feedback: record.feedback });
                  } catch {
                    setNote("Check the company, account ID, dates and file format. Nothing was replaced.");
                  }
                }}
              />
            </label>
          </div>
          <p className="text-[11.5px] text-paper-60">
            Import replaces this brief. Use fictional records only. Exclusions affect this brief, never the CRM or
            health score.
          </p>
          {note && (
            <p role="status" className="text-xs">
              {note}
            </p>
          )}
        </div>
      </details>
    </section>
  );
}
