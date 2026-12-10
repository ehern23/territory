import { NextResponse } from "next/server";
import { SF_PENDING, pkceChallenge, randomToken, redirectUri, salesforceConfig, seal } from "@/lib/salesforce";

/** GET /api/connect/salesforce: start the Salesforce sign-in (OAuth with PKCE). */
export async function GET(request: Request) {
  const cfg = salesforceConfig();
  if (!cfg) return NextResponse.json({ error: "Salesforce sync isn't set up on this deployment (needs SALESFORCE_CLIENT_ID and SALESFORCE_CLIENT_SECRET)." }, { status: 501 });
  const verifier = randomToken(48);
  const state = randomToken(16);
  const url = new URL(`${cfg.loginUrl}/services/oauth2/authorize`);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: cfg.clientId,
    redirect_uri: redirectUri(request),
    scope: "api refresh_token",
    code_challenge: await pkceChallenge(verifier),
    code_challenge_method: "S256",
    state,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set(SF_PENDING, await seal({ verifier, state }, cfg.clientSecret), {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:",
    sameSite: "lax",
    path: "/api/connect/salesforce",
    maxAge: 600,
  });
  return res;
}
