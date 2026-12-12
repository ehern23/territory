import { SF_SESSION, salesforceConfig } from "@/lib/salesforce";
import { exaConfigured } from "@/lib/exa";
import { gmailConfig, readSession } from "@/lib/gmail";

/**
 * GET /api/connect: which connections this deployment supports and which this
 * browser has made. Never reveals a key or token.
 */
export async function GET(request: Request) {
  const sf = salesforceConfig();
  return Response.json({
    exa: { configured: exaConfigured() },
    salesforce: { configured: !!sf, connected: !!sf && new RegExp(`${SF_SESSION}=`).test(request.headers.get("cookie") ?? "") },
    gmail: { configured: !!gmailConfig(), connected: !!(await readSession(request)) },
    anthropic: { configured: !!process.env.ANTHROPIC_API_KEY },
  });
}
