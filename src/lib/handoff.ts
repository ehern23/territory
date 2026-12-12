import { randomBytes, createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync, readFileSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { request, type Revision, type Workspace } from "@/domain/handoff";
const key = () => randomBytes(32).toString("hex");
const digest = (v: string) => createHash("sha256").update(v).digest("hex");
type Room = { owner: string; guest?: string; scope: string; expires: number; history: Revision[]; seen: string[] };
// Single-process local pilot. The synchronous compare and rename run together
// without yielding between a version check and its write.
export function transact(dir: string, body: unknown, now = Date.now()): { status: number; data?: Workspace } {
  const parsed = request.safeParse(body);
  if (!parsed.success) return { status: 400 };
  const { scope, token, op, version, edit, nonce } = parsed.data;
  const id = op === "start" ? randomBytes(16).toString("hex") : token?.split(".")[0];
  const deny = { status: 403 };
  if (!id) return deny;
  const file = join(dir, id + ".json");
  function persist(room: Room) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const temp = file + "." + key();
    writeFileSync(temp, JSON.stringify(room), { mode: 0o600, flag: "wx" });
    renameSync(temp, file);
  }
  if (op === "start") {
    const secret = id + "." + key();
    persist({ scope: digest(scope), owner: digest(secret), expires: now + 86400000 * 7, history: [], seen: [] });
    return { status: 200, data: { role: "SDR", token: secret, history: [] } };
  }
  if (!token || !existsSync(file)) return deny;
  const room = JSON.parse(readFileSync(file, "utf8")) as Room;
  if (room.expires <= now) {
    unlinkSync(file);
    return deny;
  }
  const role = digest(token) === room.owner ? "SDR" : digest(token) === room.guest ? "AE" : null;
  if (!role || room.scope !== digest(scope)) return deny;
  const data: Workspace = { role, history: room.history };
  if (op === "read") return { status: 200, data };
  if (op === "save") {
    if (!nonce || !edit) return { status: 400 };
    if (room.seen.includes(nonce)) return { status: 200, data };
    if (version !== (room.history[0]?.version ?? 0)) return { status: 409, data };
    room.history.unshift({ ...edit, version: version + 1, by: role, at: new Date(now).toISOString() });
    room.history.length = Math.min(30, room.history.length);
    room.seen = [nonce, ...room.seen.slice(0, 99)];
  } else {
    if (role !== "SDR") return deny;
    if (op === "delete") {
      unlinkSync(file);
      return { status: 204 };
    }
    if (op === "revoke") delete room.guest;
    if (op === "invite") {
      data.invite = id + "." + key();
      room.guest = digest(data.invite);
    }
  }
  persist(room);
  return { status: 200, data };
}
