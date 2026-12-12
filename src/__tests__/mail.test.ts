import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, POST } from "@/app/api/mail/route";
import { GET as connect } from "@/app/api/connect/gmail/route";
import { GET as callback } from "@/app/api/connect/gmail/callback/route";
import { GET as status } from "@/app/api/connect/route";
import { GMAIL_SCOPE, GMAIL_SESSION, rawMessage } from "@/lib/gmail";
import { seal } from "@/lib/salesforce";
import { realAddress, sendApproved, useMailStore } from "@/intel/mail";
import { answerChore, startDay, useDayStore, waiting } from "@/store/useDayStore";
import { useRevenueStore } from "@/store/useRevenueStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useTrustStore } from "@/store/useTrustStore";

const ORIGIN = "https://territory.test";
const letter = { id: "a", to: "thea@example.com", name: "Thea Halloran", subject: "Hello", text: "Hi Thea,\n\nCoffee?" };
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}/api/mail`, { method: "POST", headers: { origin: ORIGIN, host: "territory.test", "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const signedIn = async (s = { accessToken: "old", refreshToken: "r" }) => ({ cookie: `other=1; ${GMAIL_SESSION}=${await seal(s, "shh")}` });
const decode = (raw: string) => Buffer.from(raw, "base64url").toString("utf8");
const google = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  vi.stubEnv("GOOGLE_CLIENT_ID", "id");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "shh");
  google.mockReset().mockImplementation(async () => Response.json({ id: "1" }));
  vi.stubGlobal("fetch", (url: string | URL, init?: RequestInit) => google(String(url), init));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  useMailStore.setState({ connected: false });
  useRevenueStore.setState({ byProfile: {} });
});

describe("POST /api/mail", () => {
  it("sends nothing without a key, a sign-in, or from another site", async () => {
    expect((await POST(post({ letters: [letter] }))).status).toBe(401);
    expect((await POST(post({ letters: [letter] }, { ...(await signedIn()), origin: "https://elsewhere.test" }))).status).toBe(403);
    expect((await POST(post({ letters: [letter] }, { cookie: `${GMAIL_SESSION}=${await seal({ accessToken: "x" }, "another secret")}` }))).status).toBe(401);
    expect((await DELETE(post({}, { origin: "https://elsewhere.test" }))).status).toBe(403);
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    expect((await POST(post({ letters: [letter] }, await signedIn()))).status).toBe(501);
    expect(google).not.toHaveBeenCalled();
  });

  it("turns away a bad address, an empty letter, and more than a morning's worth", async () => {
    const h = await signedIn();
    for (const letters of [[], [{ ...letter, to: "thea" }], [{ ...letter, to: "a@b.co\r\nBcc: c@d.co" }], [{ ...letter, text: "" }], Array.from({ length: 7 }, () => letter)]) {
      expect((await POST(post({ letters }, h))).status).toBe(400);
    }
    expect(google).not.toHaveBeenCalled();
  });

  it("sends each letter once, and says which went", async () => {
    google.mockResolvedValueOnce(Response.json({ id: "1" })).mockResolvedValueOnce(new Response("no", { status: 500 }));
    const res = await POST(post({ letters: [letter, { ...letter, id: "b" }] }, await signedIn()));
    expect(await res.json()).toEqual({ sent: ["a"], failed: ["b"] });
    expect(google).toHaveBeenCalledTimes(2);
    expect(new Headers(google.mock.calls[0][1]!.headers).get("authorization")).toBe("Bearer old");
  });

  it("renews a session that has run out, keeps the new one, and forgets one that can't be renewed", async () => {
    google.mockImplementation(async (url, init) => {
      if (url.includes("oauth2")) return Response.json({ access_token: "new" });
      return new Headers(init!.headers).get("authorization") === "Bearer new" ? Response.json({}) : new Response("", { status: 401 });
    });
    const res = await POST(post({ letters: [letter, { ...letter, id: "b" }] }, await signedIn()));
    expect(await res.json()).toEqual({ sent: ["a", "b"], failed: [] });
    expect(res.headers.get("set-cookie")).toMatch(/territory_gmail=.+HttpOnly/i);
    expect(google).toHaveBeenCalledTimes(4);

    google.mockImplementation(async () => new Response("", { status: 401 }));
    const gone = await POST(post({ letters: [letter] }, await signedIn()));
    expect(gone.status).toBe(401);
    expect(gone.headers.get("set-cookie")).toMatch(/territory_gmail=;/);
  });
});

describe("the email itself", () => {
  it("carries the words whole, in any language", () => {
    const text = "Hi Zoë,\n\n" + "Worth a look, I think. ".repeat(20) + "\n\nAna";
    const [head, body] = decode(rawMessage({ to: "z@example.com", name: 'Zoë "Z" Ångström', subject: "Café: “Burst serving for localization models”, in two weeks", text })).split("\r\n\r\n");
    expect(head).toMatch(/^To: =\?UTF-8\?B\?.+\?= <z@example\.com>\r\nSubject: =\?UTF-8\?B\?/);
    expect(Buffer.from(body, "base64").toString("utf8")).toBe(text.replace(/\n/g, "\r\n"));
    for (const line of [...head.split("\r\n"), ...body.split("\r\n")]) expect(line.length).toBeLessThanOrEqual(100);
    const subject = [...head.split("Subject: ")[1].split("\r\nMIME")[0].matchAll(/=\?UTF-8\?B\?(.+?)\?=/g)].map((m) => Buffer.from(m[1], "base64").toString("utf8")).join("");
    expect(subject).toBe("Café: “Burst serving for localization models”, in two weeks");
  });

  it("can't be given extra headers through a subject or a name", () => {
    const head = decode(rawMessage({ ...letter, name: 'Thea"\r\nBcc: x@y.co', subject: "Hi\r\nBcc: x@y.co" })).split("\r\n\r\n")[0];
    expect(head.split("\r\n").some((l) => /^bcc:/i.test(l))).toBe(false);
  });
});

describe("signing in to Gmail", () => {
  it("asks only to send, and needs the same browser to finish", async () => {
    const start = await connect(new Request(`${ORIGIN}/api/connect/gmail`));
    const to = new URL(start.headers.get("location")!);
    expect(to.origin).toBe("https://accounts.google.com");
    expect(to.searchParams.get("scope")).toBe(GMAIL_SCOPE);
    expect(to.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/connect/gmail/callback`);
    const pending = start.headers.get("set-cookie")!.split(";")[0];
    const back = (state: string, cookie: string) => callback(new Request(`${ORIGIN}/api/connect/gmail/callback?code=c&state=${state}`, { headers: { cookie } }));
    google.mockImplementation(async () => Response.json({ access_token: "t", refresh_token: "r", scope: GMAIL_SCOPE }));
    const state = to.searchParams.get("state")!;
    expect((await back("wrong", pending)).status).toBe(400);
    expect((await back(state, "")).status).toBe(400);
    expect(google).not.toHaveBeenCalled();
    const ok = await back(state, pending);
    expect(ok.headers.get("location")).toBe(`${ORIGIN}/`);
    const session = ok.headers.getSetCookie().find((c) => c.startsWith(`${GMAIL_SESSION}=`) && !/Max-Age=0/.test(c))!;
    expect(session).toMatch(/HttpOnly/i);
    expect(session).not.toContain("access");
    const s = await (await status(new Request(`${ORIGIN}/api/connect`, { headers: { cookie: session.split(";")[0] } }))).json();
    expect(s.gmail).toEqual({ configured: true, connected: true });
    // The one permission unticked on Google's page is not a sign-in.
    google.mockImplementation(async () => Response.json({ access_token: "t", scope: "openid" }));
    expect((await back(state, pending)).status).toBe(400);
  });
});

describe("letters that really leave", () => {
  const S = () => useTerritoryStore.getState();
  const D = () => useDayStore.getState();
  const inCrm = (accountId: string, name: string, email?: string) =>
    useRevenueStore.setState({ byProfile: { [S().profile.id]: { accounts: { [accountId]: { contacts: [{ name, email }], opportunities: [], calls: [], sources: ["salesforce"] } }, log: [] } } });

  beforeEach(() => {
    useTrustStore.setState({ yes: {}, declinedAt: {}, handles: [] });
    useDayStore.setState({ phase: null, chore: null, queue: [], approved: [], delivered: 0, alone: [], offer: null, answered: new Set() });
  });

  it("never include the demo's people", async () => {
    useMailStore.setState({ connected: true });
    for (const c of waiting()) expect(realAddress(c)).toBeNull();
    await sendApproved(waiting());
    expect(google).not.toHaveBeenCalled();
  });

  it("go to a person in the seller's own CRM, on that account, once Gmail is signed in to", async () => {
    const chore = waiting()[0];
    inCrm(chore.accountId, chore.contact.name.toUpperCase(), "real@example.com");
    expect(realAddress(chore)).toBeNull();
    useMailStore.setState({ connected: true });
    expect(realAddress(chore)).toBe("real@example.com");
    expect(realAddress({ ...chore, accountId: "another" })).toBeNull();
    google.mockImplementation(async () => Response.json({ sent: [chore.id], failed: [] }));
    await sendApproved(waiting());
    const { letters } = JSON.parse(google.mock.calls[0][1]!.body as string);
    expect(letters).toMatchObject([{ id: chore.id, to: "real@example.com", subject: chore.draft.subject }]);
  });

  it("wait for the last card, go once, and are always asked about, however much is trusted", async () => {
    const chore = waiting()[0];
    inCrm(chore.accountId, chore.contact.name, "real@example.com");
    useMailStore.setState({ connected: true });
    useTrustStore.setState({ yes: {}, declinedAt: {}, handles: ["follow-up", "meeting", "hello", "news"] });
    google.mockImplementation(async () => Response.json({ sent: [chore.id], failed: [] }));
    startDay();
    expect(D().alone.map((c) => c.id)).not.toContain(chore.id);
    expect(D().queue.map((c) => c.id)).toEqual([chore.id]);
    expect(google).not.toHaveBeenCalled();
    (await import("@/store/useDayStore")).nextChore();
    answerChore(true);
    await vi.waitFor(() => expect(google).toHaveBeenCalledTimes(1));
    (await import("@/store/useDayStore")).endDay();
    expect(google).toHaveBeenCalledTimes(1);
  });

  it("does not upgrade a demo approval or redirect a changed recipient", async () => {
    const c = waiting()[0];
    inCrm(c.accountId, c.contact.name, "changed@example.com");
    useMailStore.setState({ connected: true });
    await sendApproved([{ ...c, approvedAddress: null }]);
    await sendApproved([{ ...c, approvedAddress: "original@example.com" }]);
    expect(google).not.toHaveBeenCalled();
    expect(S().notices.at(-1)?.title).toBe("Not sent");
  });

  it.each([false, true])("applies a provider receipt once unless reset in flight (reset=%s)", async (reset) => {
    S().resetDemo();
    const c = waiting()[0];
    const { endDay, deliver } = await import("@/store/useDayStore");
    inCrm(c.accountId, c.contact.name, "real@example.com");
    useMailStore.setState({ connected: true });
    let finish!: (response: Response) => void;
    google.mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; }));
    useDayStore.setState({ phase: "letter", chore: { ...c, wakes: undefined }, queue: [] });
    answerChore(true);
    deliver();
    endDay();
    expect(S().journal).toHaveLength(0);
    if (reset) S().resetDemo();
    finish(Response.json({ sent: [c.id], failed: [] }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(S().journal).toHaveLength(reset ? 0 : 1);
    S().resetDemo();
  });

  it("does not credit rejected mail on animation or early exit", async () => {
    const c = waiting()[0];
    const { endDay, deliver } = await import("@/store/useDayStore");
    inCrm(c.accountId, c.contact.name, "real@example.com");
    useMailStore.setState({ connected: true });
    google.mockImplementation(async () => new Response("{}", { status: 502 }));
    useDayStore.setState({ phase: "letter", chore: c, queue: [] });
    const count = S().journal.length;
    answerChore(true);
    deliver();
    endDay();
    await vi.waitFor(() => expect(S().notices.at(-1)?.title).toBe("Not sent"));
    expect(S().journal.length).toBe(count);
  });

  it("say so when Gmail does not take one", async () => {
    const chore = waiting()[0];
    inCrm(chore.accountId, chore.contact.name, "real@example.com");
    useMailStore.setState({ connected: true });
    google.mockImplementation(async () => new Response("{}", { status: 401 }));
    await sendApproved([chore]);
    expect(S().notices.at(-1)).toMatchObject({ title: "Not sent", kind: "warning" });
    expect(S().notices.at(-1)!.body).toContain(chore.contact.first);
    expect(useMailStore.getState().connected).toBe(false);
  });
});
