import { it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { transact } from "@/lib/handoff";
it("isolates accounts, reconciles retries, rejects stale edits and revokes access", () => {
  const dir = mkdtempSync(join(tmpdir(), "handoff-"));
  try {
    const scope = "sample",
      op = "save",
      edit = { promise: "Send comparison", due: "2027-01-02", owner: "AE", done: false };
    const token = transact(dir, { scope, op: "start" }).data!.token;
    const invite = transact(dir, { scope, token, op: "invite" }).data!.invite;
    const write = { scope, op, edit, nonce: randomUUID(), version: 0, token };
    expect(transact(dir, write).data?.history[0].version).toBe(1);
    expect(transact(dir, write).data?.history.length).toBe(1);
    const other = { ...write, token: invite, nonce: randomUUID() };
    expect(transact(dir, other).status).toBe(409);
    expect(transact(dir, { ...other, version: 1 }).data?.history[0].by).toBe("AE");
    expect(transact(dir, { ...other, op: "delete" }).status).toBe(403);
    expect(transact(dir, { ...other, scope: "wrong", op: "read" })).toEqual({ status: 403 });
    expect(transact(dir, { scope, op: "revoke", token }).status).toBe(200);
    expect(transact(dir, { ...other, op: "read" })).toEqual({ status: 403 });
    expect(transact(dir, { scope, op: "delete", token }).status).toBe(204);
    expect(transact(dir, { scope, op: "read", token }).status).toBe(403);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
