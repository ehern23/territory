"use client";
import { useState, useRef, useEffect } from "react";
import { localDate } from "@/domain/history";
import type { Workspace, Command, Handoff as Entry } from "@/domain/handoff";

export function Handoff({ scope }: { scope: string }) {
  const key = "territory.room." + scope;
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState(() => {
    try {
      return sessionStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  });
  const [code, setCode] = useState("");
  const [room, setRoom] = useState<Workspace>();
  const [invite, setInvite] = useState("");
  const [msg, setMsg] = useState("");
  const [draft, setDraft] = useState<Entry>();
  const [base, setBase] = useState(0);
  const pending = useRef<{ controller: AbortController; poll: boolean } | null>(null);
  useEffect(() => () => pending.current?.controller.abort(), []);
  const [saving, setSaving] = useState(false);
  const nonce = useRef("");
  const current = room?.history[0];
  const conflict = draft && base !== (current?.version ?? 0);
  function reset() {
    pending.current?.controller.abort();
    setToken("");
    setRoom(undefined);
    setDraft(undefined);
    setInvite("");
    setCode("");
    try {
      sessionStorage.removeItem(key);
    } catch {}
  }
  async function send(op: Command["op"], access = token) {
    const poll = op === "read" && !!token;
    if (pending.current) {
      if (poll || !pending.current.poll) return;
      pending.current.controller.abort();
    }
    const controller = new AbortController();
    pending.current = { controller, poll };
    if (!poll) setSaving(true);
    try {
      const r = await fetch("/api/handoff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4500)]),
        body: JSON.stringify({
          op,
          scope,
          token: access || undefined,
          ...(op === "save" ? { version: base, edit: draft, nonce: nonce.current } : {}),
        }),
      });
      if (controller.signal.aborted) return;
      if (r.status === 403) {
        reset();
        setMsg("Access unavailable. Check the code, account and local pilot server.");
        return;
      }
      if (r.status === 204) {
        reset();
        setMsg("Workspace deleted.");
        return;
      }
      if (!r.ok && r.status !== 409) throw Error();
      const value: Workspace = await r.json();
      if (controller.signal.aborted) return;
      const secret = value.token ?? access;
      setCode("");
      setToken(secret);
      setRoom(value);
      try {
        sessionStorage.setItem(key, secret);
      } catch {}
      if (op === "save" && r.ok) setDraft(undefined);
      if (op === "invite" || op === "revoke") setInvite(value.invite ?? "");
      setMsg(op === "revoke" ? "AE access removed." : op === "save" && r.ok ? "Saved." : "");
    } catch {
      if (!controller.signal.aborted) setMsg("Couldn’t sync. Keep this panel open and retry.");
    } finally {
      if (pending.current?.controller === controller) {
        pending.current = null;
        if (!poll) setSaving(false);
      }
    }
  }
  useEffect(() => {
    if (!token || !open) return;
    const refresh = () => {
      if (!document.hidden) void send("read");
    };
    refresh();
    const t = setInterval(refresh, 4000);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", refresh);
    };
  }, [token, open]);
  function edit(v?: Entry) {
    setBase(current?.version ?? 0);
    nonce.current = crypto.randomUUID();
    setDraft({
      promise: v?.promise ?? "",
      due: v?.due ?? localDate(),
      owner: v?.owner ?? "AE",
      done: v?.done ?? false,
    });
  }
  const field = "w-full min-w-0 rounded-xl bg-black/25 border border-white/15 p-2 text-[13px]";
  return (
    <details className="surface-quiet p-4" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-[13px]">
        Team handoff {current ? " · " + current.owner + " · " + (current.done ? "Done" : current.due) : ""}
      </summary>
      <div className="flex flex-col gap-3 pt-3 text-[12px]">
        <p className="text-paper-60">
          Local pilot · Fictional data only. Each room lasts seven days. Share only the next step, owner and date.
        </p>
        <fieldset disabled={saving} className="min-w-0 flex flex-col gap-3">
          {!token ? (
            <>
              <button className="btn btn-sm" onClick={() => send("start")}>
                Create SDR workspace
              </button>
              <input
                className={field}
                aria-label="AE access code"
                type="password"
                placeholder="AE access code"
                value={code}
                onChange={(e) => setCode(e.target.value.trim())}
              />
              <button className="btn btn-sm" disabled={!code} onClick={() => send("read", code)}>
                Join as AE
              </button>
            </>
          ) : (
            <>
              <span className="eyebrow">Connected as {room?.role ?? "…"}</span>
              {current && (
                <div className="flex flex-col gap-1">
                  <strong className="text-[14px] [overflow-wrap:anywhere]">{current.promise}</strong>
                  <span>
                    {current.owner} · {current.due} · {current.done ? "Done" : "Open"}
                  </span>
                  <span className="text-paper-60">
                    Updated by {current.by} · {new Date(current.at).toLocaleString()}
                  </span>
                </div>
              )}
              {room && !draft && (
                <button className="btn btn-sm" onClick={() => edit(current)}>
                  {current ? "Edit next step" : "Add next step"}
                </button>
              )}
              {draft && (
                <form
                  className="flex flex-col gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send("save");
                  }}
                >
                  <textarea
                    className={field}
                    aria-label="Shared next step"
                    placeholder="What did we promise?"
                    maxLength={400}
                    required
                    value={draft.promise}
                    onChange={(e) => setDraft({ ...draft, promise: e.target.value })}
                  />
                  <div className="flex gap-1">
                    <select
                      aria-label="Handoff owner"
                      className={field}
                      value={draft.owner}
                      onChange={(e) => setDraft({ ...draft, owner: e.target.value as Entry["owner"] })}
                    >
                      <option>SDR</option>
                      <option>AE</option>
                    </select>
                    <input
                      required
                      aria-label="Due date"
                      className={field}
                      type="date"
                      value={draft.due}
                      onChange={(e) => setDraft({ ...draft, due: e.target.value })}
                    />
                  </div>
                  <label>
                    <input
                      type="checkbox"
                      checked={draft.done}
                      onChange={(e) => setDraft({ ...draft, done: e.target.checked })}
                    />{" "}
                    Completed
                  </label>
                  {conflict ? (
                    <>
                      <p role="alert">
                        Your teammate saved a change. Compare the latest version above with your draft.
                      </p>
                      <button type="button" className="btn btn-sm" onClick={() => edit(draft)}>
                        Keep my draft for review
                      </button>
                    </>
                  ) : (
                    <button disabled={!draft.promise.trim()} className="btn btn-sm btn-accent">
                      Save handoff
                    </button>
                  )}
                  <button type="button" className="btn btn-sm" onClick={() => setDraft(undefined)}>
                    {conflict ? "Use team version" : "Cancel"}
                  </button>
                </form>
              )}
              {!!room?.history.length && (
                <details>
                  <summary className="cursor-pointer">Version history</summary>
                  {room.history.map((h) => (
                    <p className="py-2 [overflow-wrap:anywhere]" key={h.version}>
                      #{h.version} · {h.by} · {h.due} · {h.owner} · {h.promise}{" "}
                      {!draft && h !== current && (
                        <button className="underline" onClick={() => edit(h)}>
                          Restore draft
                        </button>
                      )}
                    </p>
                  ))}
                </details>
              )}
              {room?.role === "SDR" && (
                <>
                  <button className="btn btn-sm" onClick={() => send("invite")}>
                    Issue new AE code
                  </button>
                  {invite && (
                    <>
                      <p>This replaces any earlier code. Paste into the same account in another local browser.</p>
                      <input
                        aria-label="New AE code"
                        className={field}
                        readOnly
                        value={invite}
                        onFocus={(e) => e.target.select()}
                      />
                    </>
                  )}
                  <div className="flex justify-between">
                    <button onClick={() => send("revoke")}>Revoke AE</button>
                    <button
                      onClick={() => {
                        if (confirm("Delete the workspace and its shared history?")) void send("delete");
                      }}
                    >
                      Delete room
                    </button>
                  </div>
                </>
              )}
              {room?.role === "AE" && (
                <button className="btn btn-sm" onClick={reset}>
                  Leave room
                </button>
              )}
            </>
          )}
        </fieldset>
        <span role="status">{saving ? "Syncing…" : msg}</span>
      </div>
    </details>
  );
}
