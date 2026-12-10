/**
 * Direct Salesforce sync for one seller's browser: OAuth 2.0 web-server flow
 * with PKCE, tokens sealed (AES-GCM) in an httpOnly cookie, read-only queries.
 * Server code only. Switched on by a Connected App's credentials:
 *
 *   SALESFORCE_CLIENT_ID, SALESFORCE_CLIENT_SECRET
 *   SALESFORCE_LOGIN_URL     optional, default https://login.salesforce.com (sandbox: https://test.salesforce.com)
 *   SALESFORCE_REDIRECT_URI  optional, default <origin>/api/connect/salesforce/callback
 */

export const SF_SESSION = "territory_sf";
export const SF_PENDING = "territory_sf_pending";
const API = "v62.0";

export function salesforceConfig() {
  const clientId = process.env.SALESFORCE_CLIENT_ID;
  const clientSecret = process.env.SALESFORCE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret, loginUrl: (process.env.SALESFORCE_LOGIN_URL || "https://login.salesforce.com").replace(/\/$/, "") };
}

export function redirectUri(request: Request) {
  return process.env.SALESFORCE_REDIRECT_URI || `${new URL(request.url).origin}/api/connect/salesforce/callback`;
}

const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

export function randomToken(n = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(n)));
}

export async function pkceChallenge(verifier: string) {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
}

async function key(secret: string) {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`territory-sf-cookie:${secret}`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(value: unknown, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(secret), new TextEncoder().encode(JSON.stringify(value)));
  return `${b64url(iv)}.${b64url(new Uint8Array(data))}`;
}

export async function unseal<T>(sealed: string | undefined, secret: string): Promise<T | null> {
  if (!sealed) return null;
  try {
    const [iv, data] = sealed.split(".");
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: Buffer.from(iv, "base64url") }, await key(secret), Buffer.from(data, "base64url"));
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
}

export interface SfSession {
  accessToken: string;
  refreshToken?: string;
  instanceUrl: string;
  connectedAt: string;
}

export async function exchangeCode(code: string, verifier: string, request: Request): Promise<SfSession> {
  const cfg = salesforceConfig()!;
  const res = await fetch(`${cfg.loginUrl}/services/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: redirectUri(request),
      code_verifier: verifier,
    }),
  });
  if (!res.ok) throw new Error(`Salesforce token exchange failed (${res.status})`);
  const t = (await res.json()) as { access_token: string; refresh_token?: string; instance_url: string };
  return { accessToken: t.access_token, refreshToken: t.refresh_token, instanceUrl: t.instance_url, connectedAt: new Date().toISOString() };
}

async function refresh(session: SfSession): Promise<SfSession | null> {
  const cfg = salesforceConfig();
  if (!cfg || !session.refreshToken) return null;
  const res = await fetch(`${cfg.loginUrl}/services/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: session.refreshToken, client_id: cfg.clientId, client_secret: cfg.clientSecret }),
  });
  if (!res.ok) return null;
  const t = (await res.json()) as { access_token: string; instance_url?: string };
  return { ...session, accessToken: t.access_token, instanceUrl: t.instance_url ?? session.instanceUrl };
}

/**
 * Run read-only SOQL queries. Refreshes an expired access token once; returns
 * the (possibly refreshed) session so the caller can re-seal it.
 */
export async function query<T>(session: SfSession, soql: string[]): Promise<{ results: T[][]; session: SfSession } | { expired: true }> {
  let s = session;
  for (let attempt = 0; attempt < 2; attempt++) {
    const responses = await Promise.all(
      soql.map((q) => fetch(`${s.instanceUrl}/services/data/${API}/query?q=${encodeURIComponent(q)}`, { headers: { authorization: `Bearer ${s.accessToken}` }, cache: "no-store" })),
    );
    if (responses.some((r) => r.status === 401)) {
      const next = attempt === 0 ? await refresh(s) : null;
      if (!next) return { expired: true };
      s = next;
      continue;
    }
    const bad = responses.find((r) => !r.ok);
    if (bad) throw new Error(`Salesforce query failed (${bad.status})`);
    const results = await Promise.all(responses.map(async (r) => ((await r.json()) as { records: T[] }).records ?? []));
    return { results, session: s };
  }
  return { expired: true };
}
