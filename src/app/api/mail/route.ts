import { NextResponse } from "next/server";
import { z } from "zod";
import { GMAIL_SESSION, gmailConfig, readSession, sameOrigin, sendMail } from "@/lib/gmail";
import { seal } from "@/lib/salesforce";

/**
 * POST /api/mail  { letters: [{ id, to, name, subject, text }] }
 * Sends letters the seller has approved, from the Gmail account signed in to
 * in this browser. Answers `{ sent: [id], failed: [id] }`. 501 when Gmail
 * isn't set up, 401 when this browser hasn't signed in.
 *
 * DELETE /api/mail: forget this browser's Gmail session.
 */

const Body = z.object({
  letters: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        to: z.email().max(254),
        name: z.string().min(1).max(120),
        subject: z.string().min(1).max(200),
        text: z.string().min(1).max(5000),
      }),
    )
    .min(1)
    // A morning's letters, never a mailing.
    .max(6),
});

export async function POST(request: Request) {
  const cfg = gmailConfig();
  if (!cfg) return NextResponse.json({ error: "Gmail isn't set up on this deployment." }, { status: 501 });
  if (!sameOrigin(request)) return NextResponse.json({ error: "Letters can only be sent from Territory itself." }, { status: 403 });
  const signedIn = await readSession(request);
  if (!signedIn) return NextResponse.json({ error: "Not signed in to Gmail." }, { status: 401 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Expected { letters: [{ id, to, name, subject, text }] }, six at most." }, { status: 400 });

  let session = signedIn;
  const sent: string[] = [];
  const failed: string[] = [];
  let expired = false;
  for (const { id, ...mail } of body.data.letters) {
    const r = expired ? null : await sendMail(session, mail).catch(() => null);
    if (r) session = r.session;
    if (r?.expired) expired = true;
    (r?.ok ? sent : failed).push(id);
  }
  const res = NextResponse.json({ sent, failed }, { status: sent.length ? 200 : expired ? 401 : 502 });
  if (expired) res.cookies.delete({ name: GMAIL_SESSION, path: "/api" });
  else if (session.accessToken !== signedIn.accessToken) {
    res.cookies.set(GMAIL_SESSION, await seal(session, cfg.clientSecret), { httpOnly: true, secure: new URL(request.url).protocol === "https:", sameSite: "lax", path: "/api", maxAge: 60 * 60 * 24 * 30 });
  }
  return res;
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Only from Territory itself." }, { status: 403 });
  const res = NextResponse.json({ ok: true });
  res.cookies.delete({ name: GMAIL_SESSION, path: "/api" });
  return res;
}
