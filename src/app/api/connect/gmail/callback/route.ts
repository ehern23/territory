import { NextResponse } from "next/server";
import { GMAIL_PENDING, GMAIL_SESSION, finishSignIn, gmailConfig } from "@/lib/gmail";
import { seal } from "@/lib/salesforce";

/** GET /api/connect/gmail/callback: finish the sign-in and keep the session in a sealed, httpOnly cookie. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const cfg = gmailConfig();
  const session = await finishSignIn(request).catch(() => null);
  const res = cfg && session ? NextResponse.redirect(new URL("/", url.origin)) : new NextResponse("Gmail was not connected. Nothing was saved. You can close this page or try again.", { status: 400 });
  res.cookies.delete({ name: GMAIL_PENDING, path: "/api/connect/gmail" });
  if (cfg && session) {
    res.cookies.set(GMAIL_SESSION, await seal(session, cfg.clientSecret), {
      httpOnly: true,
      secure: url.protocol === "https:",
      sameSite: "lax",
      path: "/api",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return res;
}
