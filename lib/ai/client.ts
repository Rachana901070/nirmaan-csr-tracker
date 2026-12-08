// The one place that calls the AI model. A12 as changed on 8 Dec 2026: Groq free tier,
// openai/gpt-oss-120b (Anthropic credits ran out; Gemini's free tier failed 9 of 9 probe calls).
// Server-side only: the API key never reaches the browser. Everything after this call (checks,
// run log, template fallback, human approval) is unchanged.
import "server-only";
import Groq from "groq-sdk";
import { z } from "zod";
import { config } from "@/lib/config";
import { TEMPLATE_SECTIONS } from "@/lib/donor-update/template";
import { NARRATIVE_SCHEMA, NARRATIVE_SYSTEM, narrativeUserMessage } from "./prompt";
import type { FactSheet } from "./facts";
import type { AiSentence } from "./checks";

const outputSchema = z.object({
  sentences: z.array(
    z.object({
      section: z.enum(TEMPLATE_SECTIONS),
      text: z.string(),
      factIds: z.array(z.string()),
    }),
  ),
});

export type ModelResult =
  | { ok: true; sentences: AiSentence[]; model: string; inputTokens: number; outputTokens: number }
  | { ok: false; kind: "TIMEOUT" | "ERROR"; error: string; model?: string; inputTokens?: number; outputTokens?: number };

/** Short, plain message for the screen and the run log. Never the raw provider JSON. */
function describeApiError(e: InstanceType<typeof Groq.APIError>): string {
  const status = e.status ?? 0;
  if (status === 429) return "Groq free-tier limit reached (429). Wait a minute and try again.";
  if (status === 401 || status === 403) return `Groq API key is missing or invalid (${status}).`;
  if (status === 404) return `Groq model "${config.ai.model}" was not found (404). Check AI_MODEL.`;
  if (status === 400 && /json/i.test(e.message)) return "Groq's reply did not match the required format (400).";
  if (status >= 500) return `Groq is unavailable right now (${status}). Try again in a minute.`;
  return `Groq rejected the request (${status}): ${e.message.slice(0, 160)}`;
}

export async function draftNarrative(sheet: FactSheet): Promise<ModelResult> {
  if (!process.env.GROQ_API_KEY) return { ok: false, kind: "ERROR", error: "Groq is not set up: no API key found." };

  // One overall budget (Step 5: 20 s) covers every attempt; inside it the SDK retries a 5xx or 429 once.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.ai.timeoutMs);

  try {
    const client = new Groq({ timeout: config.ai.timeoutMs, maxRetries: 1 });
    const res = await client.chat.completions.create(
      {
        model: config.ai.model,
        messages: [
          { role: "system", content: NARRATIVE_SYSTEM },
          { role: "user", content: narrativeUserMessage(sheet) },
        ],
        // Strict mode: the reply must match the schema (our schema already meets Groq's strict rules).
        response_format: {
          type: "json_schema",
          json_schema: { name: "donor_update_sentences", strict: true, schema: NARRATIVE_SCHEMA as unknown as Record<string, unknown> },
        },
        reasoning_effort: config.ai.effort,
        max_completion_tokens: 8000,
      },
      { signal: controller.signal },
    );

    const choice = res.choices[0];
    const usage = {
      model: res.model ?? config.ai.model,
      inputTokens: res.usage?.prompt_tokens ?? 0,
      outputTokens: res.usage?.completion_tokens ?? 0,
    };
    if (choice?.finish_reason === "length") return { ok: false, kind: "ERROR", error: "Groq's draft was cut off (too long).", ...usage };
    if (choice?.finish_reason && choice.finish_reason !== "stop") {
      return { ok: false, kind: "ERROR", error: `Groq stopped early (${choice.finish_reason}).`, ...usage };
    }
    const text = choice?.message?.content;
    if (!text) return { ok: false, kind: "ERROR", error: "Groq returned no draft.", ...usage };

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, kind: "ERROR", error: "Groq's reply was not in the expected format.", ...usage };
    }
    const parsed = outputSchema.safeParse(json);
    if (!parsed.success) return { ok: false, kind: "ERROR", error: "Groq's reply was not in the expected format.", ...usage };
    return { ok: true, sentences: parsed.data.sentences, ...usage };
  } catch (e) {
    if (controller.signal.aborted || e instanceof Groq.APIConnectionTimeoutError) {
      return { ok: false, kind: "TIMEOUT", error: `No reply within ${Math.round(config.ai.timeoutMs / 1000)} seconds.` };
    }
    if (e instanceof Groq.APIError && e.status) return { ok: false, kind: "ERROR", error: describeApiError(e) };
    return { ok: false, kind: "ERROR", error: `Could not reach Groq: ${(e as Error).message || "unknown error"}` };
  } finally {
    clearTimeout(timer);
  }
}
