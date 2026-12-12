import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { DEFAULT_TERRITORY, presetById, resolveTerritory } from "@/data/profiles";
import { createBudget } from "@/lib/budget";
import { checkDraft, followupPrompt } from "@/domain/followup";
import { planTour } from "@/domain/tour";
import type { Draft } from "@/domain/letter";

/**
 * POST /api/followup  { seller }
 *
 * Claude writes the follow-up the guided tour shows. The client names only a
 * built-in seller; who is written to, and every fact the letter may use, are
 * worked out here from the demo territory. So the route cannot be pointed at
 * a real person or fed a prompt, and there is one letter per seller to pay
 * for. Nothing is sent anywhere. Without ANTHROPIC_API_KEY it answers 501 and
 * the page shows its built-in letter.
 */

export const maxDuration = 30;

const MODEL = "claude-opus-5-5";
const cache = new Map<string, Draft>();
const budget = createBudget(8, 10 * 60_000);

const LetterSchema = z.object({
  subject: z.string().describe("Email subject, under 60 characters, plain and specific."),
  paragraphs: z.array(z.string()).describe("Two or three short paragraphs. No greeting and no sign-off."),
  facts: z
    .array(z.object({ phrase: z.string().describe("Words copied exactly from the paragraphs."), fact: z.string().describe("The id of the fact they rest on.") }))
    .describe("Every phrase in the letter that rests on one of the facts given."),
});

function error(status: number, message: string) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return error(501, "Live drafting is not configured on this deployment.");
  let seller: unknown;
  try {
    ({ seller } = (await request.json()) as { seller?: unknown });
  } catch {
    return error(400, "Expected a JSON body.");
  }
  const preset = typeof seller === "string" ? presetById(seller) : undefined;
  const active = preset ? resolveTerritory(preset.profile) : seller === DEFAULT_TERRITORY.profile.id ? DEFAULT_TERRITORY : null;
  if (!active) return error(404, "Live drafting covers the built-in sellers.");

  const id = active.profile.id;
  const cached = cache.get(id);
  if (cached) return Response.json(cached);
  const plan = planTour(active.territory, active.commercial);
  if (!plan) return error(404, "This territory has no follow-up to write.");
  if (!budget.spend(request)) return error(429, "Drafting limit reached for now.");

  const prompt = followupPrompt(plan.rescue, active.profile);
  // The page shows its own letter rather than wait, so one quick try is enough.
  const client = new Anthropic({ timeout: 20_000, maxRetries: 0 });
  try {
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      output_config: { format: zodOutputFormat(LetterSchema), effort: "low" },
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
    });
    if (response.stop_reason === "refusal") return error(422, "The draft was declined.");
    if (response.stop_reason === "max_tokens" || !response.parsed_output) return error(502, "The draft could not be read.");
    const draft = checkDraft(response.parsed_output, plan.rescue);
    if (!draft) return error(502, "The draft did not pass its checks.");
    cache.set(id, draft);
    return Response.json(draft);
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return error(429, "Drafting is busy right now.");
    if (err instanceof Anthropic.APIError) return error(502, `Drafting failed (${err.status ?? "network"}).`);
    return error(500, "Drafting failed unexpectedly.");
  }
}
