import { NextResponse } from "next/server";
import { z } from "zod";
import { SF_SESSION, query, salesforceConfig, seal, unseal, type SfSession } from "@/lib/salesforce";
import { fromSalesforce, salesforceQueries } from "@/domain/revenueContext";

/**
 * POST /api/crm/salesforce  { accounts: [{ id, name }] }
 * Reads the connected Salesforce org (read-only) for the territory's accounts:
 * last activity and owner, contacts, open opportunities. Answers
 * `{ accounts: { [id]: AccountContext } }`. 401 when not connected.
 *
 * DELETE /api/crm/salesforce: disconnect (forget the session cookie).
 */

const Body = z.object({ accounts: z.array(z.object({ id: z.string().max(80), name: z.string().min(2).max(80) })).min(1).max(20) });

async function session(request: Request, secret: string) {
  const raw = request.headers.get("cookie")?.match(new RegExp(`${SF_SESSION}=([^;]+)`))?.[1];
  return unseal<SfSession>(raw ? decodeURIComponent(raw) : undefined, secret);
}

export async function POST(request: Request) {
  const cfg = salesforceConfig();
  if (!cfg) return NextResponse.json({ error: "Salesforce sync isn't set up on this deployment." }, { status: 501 });
  const s = await session(request, cfg.clientSecret);
  if (!s) return NextResponse.json({ error: "Not connected to Salesforce." }, { status: 401 });
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Expected { accounts: [{ id, name }] }." }, { status: 400 });
  }
  const q = salesforceQueries(body.accounts.map((a) => a.name));
  try {
    const r = await query<Record<string, unknown>>(s, [q.accounts, q.contacts, q.opportunities]);
    if ("expired" in r) {
      const res = NextResponse.json({ error: "The Salesforce session expired. Connect again." }, { status: 401 });
      res.cookies.delete({ name: SF_SESSION, path: "/api" });
      return res;
    }
    const [accounts, contacts, opportunities] = r.results;
    const res = NextResponse.json({ accounts: fromSalesforce({ accounts, contacts, opportunities }, body.accounts), syncedAt: new Date().toISOString() });
    if (r.session.accessToken !== s.accessToken) {
      res.cookies.set(SF_SESSION, await seal(r.session, cfg.clientSecret), { httpOnly: true, secure: new URL(request.url).protocol === "https:", sameSite: "lax", path: "/api", maxAge: 60 * 60 * 24 * 30 });
    }
    return res;
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Salesforce sync failed." }, { status: 502 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete({ name: SF_SESSION, path: "/api" });
  return res;
}
