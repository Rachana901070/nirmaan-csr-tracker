// The one place that calls the AI model (AI1 and AI2, plan T14 and T18). A12 as changed on 8 Dec 2026: Groq free tier,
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
import { SUGGEST_SCHEMA, SUGGEST_SYSTEM, suggestOutputSchema, suggestUserMessage, type SuggestInput, type SuggestOutput } from "./suggest-prompt";
import type { AiSentence } from "./checks";
import { REPORT_NARRATIVE_SYSTEM, reportNarrativeSchema, reportNarrativeUserMessage, type ReportFactSheet } from "./report-narrative";

const outputSchema = z.object({
  sentences: z.array(
    z.object({
      section: z.enum(TEMPLATE_SECTIONS),
      text: z.string(),
      factIds: z.array(z.string()),
    }),
  ),
});

type Usage = { model: string; inputTokens: number; outputTokens: number };
type Failure = { ok: false; kind: "TIMEOUT" | "ERROR"; error: string; model?: string; inputTokens?: number; outputTokens?: number };
export type ModelResult = ({ ok: true; sentences: AiSentence[] } & Usage) | Failure;
export type StructuredResult<T> = ({ ok: true; data: T } & Usage) | Failure;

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

/**
 * One structured call (AI1 and AI2 share it): system + user message in, JSON matching `schema` out,
 * validated again with Zod. One overall budget (Step 5: 20 s); the SDK retries a 5xx or 429 once inside it.
 */
async function callStructured<T>(args: {
  name: string;
  system: string;
  user: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
  maxTokens: number;
}): Promise<StructuredResult<T>> {
  if (!process.env.GROQ_API_KEY) return { ok: false, kind: "ERROR", error: "Groq is not set up: no API key found." };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.ai.timeoutMs);

  try {
    const client = new Groq({ timeout: config.ai.timeoutMs, maxRetries: 1 });
    const res = await client.chat.completions.create(
      {
        model: config.ai.model,
        messages: [
          { role: "system", content: args.system },
          { role: "user", content: args.user },
        ],
        // Strict mode: the reply must match the schema.
        response_format: { type: "json_schema", json_schema: { name: args.name, strict: true, schema: args.jsonSchema } },
        reasoning_effort: config.ai.effort,
        max_completion_tokens: args.maxTokens,
      },
      { signal: controller.signal },
    );

    const choice = res.choices[0];
    const usage = {
      model: res.model ?? config.ai.model,
      inputTokens: res.usage?.prompt_tokens ?? 0,
      outputTokens: res.usage?.completion_tokens ?? 0,
    };
    if (choice?.finish_reason === "length") return { ok: false, kind: "ERROR", error: "Groq's reply was cut off (too long).", ...usage };
    if (choice?.finish_reason && choice.finish_reason !== "stop") {
      return { ok: false, kind: "ERROR", error: `Groq stopped early (${choice.finish_reason}).`, ...usage };
    }
    const text = choice?.message?.content;
    if (!text) return { ok: false, kind: "ERROR", error: "Groq returned nothing.", ...usage };

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, kind: "ERROR", error: "Groq's reply was not in the expected format.", ...usage };
    }
    const parsed = args.zodSchema.safeParse(json);
    if (!parsed.success) return { ok: false, kind: "ERROR", error: "Groq's reply was not in the expected format.", ...usage };
    return { ok: true, data: parsed.data, ...usage };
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

/** AI1: donor-update narrative as cited sentences. */
export async function draftNarrative(sheet: FactSheet): Promise<ModelResult> {
  const r = await callStructured({
    name: "donor_update_sentences",
    system: NARRATIVE_SYSTEM,
    user: narrativeUserMessage(sheet),
    jsonSchema: NARRATIVE_SCHEMA as unknown as Record<string, unknown>,
    zodSchema: outputSchema,
    maxTokens: 8000,
  });
  return r.ok ? { ok: true, sentences: r.data.sentences, model: r.model, inputTokens: r.inputTokens, outputTokens: r.outputTokens } : r;
}

/** Draft with AI for the visual report (R8): cited sentences, one narrative per section (Overview, P1, P2, …). */
export async function draftReportNarrative(sheet: ReportFactSheet): Promise<ModelResult> {
  const keys = sheet.sections.map((x) => x.key);
  const zodSchema = z.object({
    sentences: z.array(z.object({ section: z.string().refine((v) => keys.includes(v)), text: z.string(), factIds: z.array(z.string()) })),
  });
  const r = await callStructured({
    name: "donor_report_sentences",
    system: REPORT_NARRATIVE_SYSTEM,
    user: reportNarrativeUserMessage(sheet),
    jsonSchema: reportNarrativeSchema(keys) as unknown as Record<string, unknown>,
    zodSchema,
    maxTokens: 8000,
  });
  return r.ok ? { ok: true, sentences: r.data.sentences, model: r.model, inputTokens: r.inputTokens, outputTokens: r.outputTokens } : r;
}

/** AI2: suggested update-form fields from an Operations Manager's quick note. */
export async function suggestUpdateFields(input: SuggestInput): Promise<StructuredResult<SuggestOutput>> {
  return callStructured({
    name: "progress_update_suggestion",
    system: SUGGEST_SYSTEM,
    user: suggestUserMessage(input),
    jsonSchema: SUGGEST_SCHEMA as unknown as Record<string, unknown>,
    zodSchema: suggestOutputSchema,
    maxTokens: 2000,
  });
}
