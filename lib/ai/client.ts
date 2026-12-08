// Server-side Gemini integration. The API key never reaches the browser.
import "server-only";
import { GoogleGenAI } from "@google/genai";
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

export async function draftNarrative(sheet: FactSheet): Promise<ModelResult> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return {
      ok: false,
      kind: "ERROR",
      error: "Gemini is not set up: no API key found.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.ai.timeoutMs);

  try {
    const client = new GoogleGenAI({ apiKey });

    const res = await client.models.generateContent({
      model: config.ai.model,
      contents: narrativeUserMessage(sheet),
      config: {
        systemInstruction: NARRATIVE_SYSTEM,
        responseMimeType: "application/json",
        responseJsonSchema: NARRATIVE_SCHEMA,
        maxOutputTokens: 8000,
        abortSignal: controller.signal,
      },
    });

    const usage = {
      model: res.modelVersion ?? config.ai.model,
      inputTokens: res.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: res.usageMetadata?.candidatesTokenCount ?? 0,
    };

    if (!res.text) {
      return {
        ok: false,
        kind: "ERROR",
        error: "Gemini returned no draft.",
        ...usage,
      };
    }

    let json: unknown;

    try {
      json = JSON.parse(res.text);
    } catch {
      return {
        ok: false,
        kind: "ERROR",
        error: "Gemini's reply was not in the expected format.",
        ...usage,
      };
    }

    const parsed = outputSchema.safeParse(json);

    if (!parsed.success) {
      return {
        ok: false,
        kind: "ERROR",
        error: "Gemini's reply was not in the expected format.",
        ...usage,
      };
    }

    return {
      ok: true,
      sentences: parsed.data.sentences,
      ...usage,
    };
  } catch (e) {
    if (controller.signal.aborted) {
      return {
        ok: false,
        kind: "TIMEOUT",
        error: `No reply within ${Math.round(config.ai.timeoutMs / 1000)} seconds.`,
      };
    }

    return {
      ok: false,
      kind: "ERROR",
      error: e instanceof Error ? e.message : "Unknown Gemini API error.",
    };
  } finally {
    clearTimeout(timer);
  }
}
