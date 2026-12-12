import { pkceChallenge, randomToken, seal, unseal } from "./salesforce";

/**
 * Sending the letters a seller has approved from their own Gmail: OAuth 2.0
 * with PKCE, tokens sealed (AES-GCM) in an httpOnly cookie in the browser that
 * signed in, and permission to send only (it can't read anyone's mail). There
 * is no shared mailbox: a visitor who hasn't signed in can't send anything.
 * Server code only. Switched on by a Google OAuth client's credentials:
 *
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
 *   GOOGLE_REDIRECT_URI  optional, default <origin>/api/connect/gmail/callback
 */

export const GMAIL_SESSION = "territory_gmail";
export const GMAIL_PENDING = "territory_gmail_pending";
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

export interface GmailSession {
  accessToken: string;
  refreshToken?: string;
}

export interface Mail {
  to: string;
  name: string;
  subject: string;
  text: string;
}

export function gmailConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

const redirectUri = (request: Request) => process.env.GOOGLE_REDIRECT_URI || `${new URL(request.url).origin}/api/connect/gmail/callback`;

/** Only this site's own pages may ask. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  try {
    return !!origin && new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function cookie(request: Request, name: string): string | undefined {
  const raw = request.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))?.[1];
  return raw ? decodeURIComponent(raw) : undefined;
}

export async function readSession(request: Request): Promise<GmailSession | null> {
  const cfg = gmailConfig();
  return cfg ? unseal<GmailSession>(cookie(request, GMAIL_SESSION), cfg.clientSecret) : null;
}

export async function signInUrl(request: Request) {
  const cfg = gmailConfig()!;
  const verifier = randomToken(48);
  const state = randomToken(16);
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: cfg.clientId,
    redirect_uri: redirectUri(request),
    scope: GMAIL_SCOPE,
    // Asked for every time, because Google only hands over a refresh token with it.
    access_type: "offline",
    prompt: "consent",
    code_challenge: await pkceChallenge(verifier),
    code_challenge_method: "S256",
    state,
  }).toString();
  return { url, pending: await seal({ verifier, state }, cfg.clientSecret) };
}

async function token(params: Record<string, string>) {
  const cfg = gmailConfig()!;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, client_id: cfg.clientId, client_secret: cfg.clientSecret }),
  });
  return res.ok ? ((await res.json()) as { access_token: string; refresh_token?: string; scope?: string }) : null;
}

/** The session for a finished sign-in, or null if it can't be used to send. */
export async function finishSignIn(request: Request): Promise<GmailSession | null> {
  const cfg = gmailConfig();
  if (!cfg) return null;
  const q = new URL(request.url).searchParams;
  const pending = await unseal<{ verifier: string; state: string }>(cookie(request, GMAIL_PENDING), cfg.clientSecret);
  const code = q.get("code");
  if (!pending || !code || q.get("state") !== pending.state) return null;
  const t = await token({ grant_type: "authorization_code", code, redirect_uri: redirectUri(request), code_verifier: pending.verifier });
  // The person can untick the one permission on Google's page.
  if (!t || (t.scope !== undefined && !t.scope.split(" ").includes(GMAIL_SCOPE))) return null;
  return { accessToken: t.access_token, refreshToken: t.refresh_token };
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
/** A header value: one line, and encoded when it isn't plain ASCII. */
function header(value: string): string {
  const line = value.replace(/[\r\n\t]+/g, " ").trim();
  if (/^[\x20-\x7e]*$/.test(line)) return line;
  // An encoded word may be 75 characters at most, so a long one is folded; never in the middle of a character.
  const words: string[] = [];
  let word = "";
  for (const ch of line) {
    if (Buffer.byteLength(word + ch) > 42) {
      words.push(word);
      word = "";
    }
    word += ch;
  }
  return [...words, word].map((w) => `=?UTF-8?B?${b64(w)}?=`).join("\r\n ");
}

/** The letter as an email, in the form Gmail takes. Gmail fills in who it is from. */
export function rawMessage({ to, name, subject, text }: Mail): string {
  const plain = header(name);
  const who = plain.startsWith("=?") ? plain : `"${plain.replace(/["\\]/g, "")}"`;
  const message = [
    `To: ${who} <${to}>`,
    `Subject: ${header(subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(text.replace(/\r?\n/g, "\r\n")).replace(/.{76}/g, "$&\r\n"),
  ].join("\r\n");
  return Buffer.from(message, "utf8").toString("base64url");
}

/**
 * Send one email. A session that has run out is renewed once; `session` comes
 * back changed when it was. An email is only ever tried again after a 401,
 * when Gmail has said it did not take it, so nobody is written to twice.
 */
export async function sendMail(session: GmailSession, mail: Mail): Promise<{ ok: boolean; expired?: true; session: GmailSession }> {
  let s = session;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(SEND_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${s.accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ raw: rawMessage(mail) }),
    });
    if (res.status !== 401) return { ok: res.ok, session: s };
    const t = attempt === 0 && s.refreshToken ? await token({ grant_type: "refresh_token", refresh_token: s.refreshToken }) : null;
    if (!t) break;
    s = { ...s, accessToken: t.access_token };
  }
  return { ok: false, expired: true, session: s };
}
