import { transact } from "@/lib/handoff";
export const runtime = "nodejs";
export async function POST(req: Request) {
  const dir = process.env.TERRITORY_PILOT_DIR;
  const host = req.headers.get("host");
  if (
    !dir ||
    !host ||
    !/^127\.0\.0\.1:\d+$/.test(host) ||
    req.headers.get("origin") !== "http://" + host ||
    req.headers.get("content-type") !== "application/json"
  )
    return new Response(null, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > 8192) return new Response(null, { status: 413 });
  try {
    const text = await req.text();
    if (text.length > 8192) return new Response(null, { status: 413 });
    const { status, data } = transact(dir, JSON.parse(text));
    return new Response(data ? JSON.stringify(data) : null, {
      status,
      headers: { "Cache-Control": "no-store", "Content-Type": "application/json" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
