import { NextResponse } from "next/server";
import { GMAIL_PENDING, gmailConfig, signInUrl } from "@/lib/gmail";

/** GET /api/connect/gmail: start the Google sign-in (OAuth with PKCE), asking only for permission to send. */
export async function GET(request: Request) {
  if (!gmailConfig()) return NextResponse.json({ error: "Gmail isn't set up on this deployment (needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET)." }, { status: 501 });
  const { url, pending } = await signInUrl(request);
  const res = NextResponse.redirect(url);
  res.cookies.set(GMAIL_PENDING, pending, {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:",
    sameSite: "lax",
    path: "/api/connect/gmail",
    maxAge: 600,
  });
  return res;
}
