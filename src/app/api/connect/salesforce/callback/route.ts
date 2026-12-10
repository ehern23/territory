import { NextResponse } from "next/server";
import { SF_PENDING, SF_SESSION, exchangeCode, salesforceConfig, seal, unseal } from "@/lib/salesforce";

/** GET /api/connect/salesforce/callback: finish the sign-in and keep the session in a sealed, httpOnly cookie. */
export async function GET(request: Request) {
  const cfg = salesforceConfig();
  const url = new URL(request.url);
  const back = (status: string) => {
    const res = NextResponse.redirect(new URL(`/?connections=salesforce-${status}`, url.origin));
    res.cookies.delete({ name: SF_PENDING, path: "/api/connect/salesforce" });
    return res;
  };
  if (!cfg) return back("unavailable");
  const cookie = request.headers.get("cookie")?.match(new RegExp(`${SF_PENDING}=([^;]+)`))?.[1];
  const pending = await unseal<{ verifier: string; state: string }>(cookie ? decodeURIComponent(cookie) : undefined, cfg.clientSecret);
  const code = url.searchParams.get("code");
  if (!pending || !code || url.searchParams.get("state") !== pending.state) return back("failed");
  try {
    const session = await exchangeCode(code, pending.verifier, request);
    const res = back("connected");
    res.cookies.set(SF_SESSION, await seal(session, cfg.clientSecret), {
      httpOnly: true,
      secure: url.protocol === "https:",
      sameSite: "lax",
      path: "/api",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch {
    return back("failed");
  }
}
