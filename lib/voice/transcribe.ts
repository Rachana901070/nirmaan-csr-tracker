// Voice notes (E2, E3): the one speech-to-text call. Groq Whisper large-v3, translate mode (V2, V3): any of the six
// languages, or a mix, comes back as English text. temperature 0 and a vocabulary prompt keep names and numbers.
// The audio is passed through in memory and never written anywhere (V4).
import Groq, { toFile } from "groq-sdk";
import { config } from "@/lib/config";
import type { Segment } from "./gate";

export type AudioInput = { bytes: Uint8Array; mime: string; filename: string };
export type TranscribeResult =
  | { ok: true; text: string; segments: Segment[]; language: string | null; durationSec: number | null; model: string }
  | { ok: false; kind: "TIMEOUT" | "ERROR"; error: string; model: string };
export type Transcriber = (audio: AudioInput, prompt: string) => Promise<TranscribeResult>;

type VerboseTranslation = { text: string; language?: string; duration?: number; segments?: Segment[] };

function describe(e: unknown): string {
  if (e instanceof Groq.APIError && e.status) {
    if (e.status === 429) return "the speech service is busy (429). Wait a minute and try again.";
    if (e.status === 401 || e.status === 403) return "the speech service key is missing or invalid.";
    if (e.status === 413) return "the recording is too large.";
    if (e.status === 400) return "the speech service couldn't read this recording.";
    if (e.status >= 500) return `the speech service is unavailable right now (${e.status}).`;
    return `the speech service refused the request (${e.status}).`;
  }
  return `could not reach the speech service (${(e as Error)?.message || "unknown error"}).`;
}

export const groqTranscriber: Transcriber = async (audio, prompt) => {
  const model = config.voice.model;
  if (!process.env.GROQ_API_KEY) return { ok: false, kind: "ERROR", error: "the speech service is not set up (no API key).", model };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.voice.timeoutMs);
  try {
    const client = new Groq({ timeout: config.voice.timeoutMs, maxRetries: 0 });
    const file = await toFile(audio.bytes, audio.filename, { type: audio.mime });
    const res = (await client.audio.translations.create(
      { file, model, prompt: prompt || undefined, response_format: "verbose_json", temperature: 0 },
      { signal: controller.signal },
    )) as unknown as VerboseTranslation;
    return {
      ok: true,
      text: (res.text ?? "").trim(),
      segments: (res.segments ?? []).map((s) => ({ text: s.text, no_speech_prob: s.no_speech_prob, avg_logprob: s.avg_logprob, compression_ratio: s.compression_ratio })),
      language: res.language ?? null,
      durationSec: typeof res.duration === "number" ? res.duration : null,
      model,
    };
  } catch (e) {
    if (controller.signal.aborted || e instanceof Groq.APIConnectionTimeoutError) return { ok: false, kind: "TIMEOUT", error: "the speech service took too long.", model };
    return { ok: false, kind: "ERROR", error: describe(e), model };
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Test double, for the check scripts and the browser test only. The "audio" is UTF-8 text:
 * FAKE:{"text": "...", "segments": [...]} gives that result; FAKE-ERROR and FAKE-TIMEOUT give those failures.
 * Never used in production (see pickTranscriber).
 */
export const fakeTranscriber: Transcriber = async (audio) => {
  const model = "fake-whisper";
  const s = new TextDecoder().decode(audio.bytes.slice(0, 4096));
  if (s.startsWith("FAKE-TIMEOUT")) return { ok: false, kind: "TIMEOUT", error: "the speech service took too long.", model };
  if (s.startsWith("FAKE-ERROR")) return { ok: false, kind: "ERROR", error: "the speech service is unavailable right now (503).", model };
  const json = s.startsWith("FAKE:") ? s.slice(5) : "";
  try {
    const v = JSON.parse(json) as VerboseTranslation;
    return { ok: true, text: v.text ?? "", segments: v.segments ?? [], language: v.language ?? "english", durationSec: v.duration ?? 5, model };
  } catch {
    // Real audio from the browser's fake microphone (Playwright): a fixed, valid English note.
    return { ok: true, text: "Two out of five toilet blocks are completed in Nashik. The rest is delayed because cement has not arrived.", segments: [], language: "english", durationSec: 5, model };
  }
};

/** The fake is allowed only outside production and only when switched on explicitly. */
export function pickTranscriber(): Transcriber {
  if (process.env.VOICE_FAKE_TRANSCRIBER === "true" && process.env.NODE_ENV !== "production") return fakeTranscriber;
  return groqTranscriber;
}
