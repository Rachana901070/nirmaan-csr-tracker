// Voice notes (E2, E3): reading and checking an upload, then the one speech-to-text call with its gate and log row.
// Order: switch, size header, form, type, size, length, limits, then (only then) the external call.
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { config } from "@/lib/config";
import { checkNote, type GateReason, type Segment } from "./gate";
import { acquireVoiceSlot, checkVoiceLimits, VoiceError } from "./limits";
import type { Transcriber } from "./transcribe";

/** What browsers record: Chrome, Edge, Firefox (webm or ogg with opus) and Safari or iPhone (mp4 with aac). */
const MIME_EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "mp4",
  "audio/x-m4a": "m4a",
  "audio/m4a": "m4a",
  "audio/aac": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};
export const MIN_MS = 1500;

export type VoiceUpload = { bytes: Uint8Array; mime: string; filename: string; durationMs: number; sha256: string; fields: FormData };

export function assertVoiceEnabled(): void {
  if (!config.voice.enabled) throw new VoiceError(503, "disabled", "Voice notes are switched off. Type your note instead.");
}

export async function readVoiceUpload(request: Request): Promise<VoiceUpload> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > config.voice.maxBytes + 64 * 1024) throw new VoiceError(413, "too_large", "That recording is too large. Keep voice notes under a minute.");
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new VoiceError(400, "bad_request", "The recording didn't arrive. Please try again.");
  }
  const audio = form.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) throw new VoiceError(400, "no_audio", "The recording didn't arrive. Please try again.");
  const mime = (audio.type || "").split(";")[0].trim().toLowerCase();
  const ext = MIME_EXT[mime];
  if (!ext) throw new VoiceError(415, "bad_type", "This kind of recording isn't supported. Type your note instead.");
  if (audio.size > config.voice.maxBytes) throw new VoiceError(413, "too_large", "That recording is too large. Keep voice notes under a minute.");
  const durationMs = Number(form.get("durationMs"));
  if (!Number.isFinite(durationMs) || durationMs <= 0) throw new VoiceError(400, "bad_request", "The recording didn't arrive. Please try again.");
  if (durationMs < MIN_MS) throw new VoiceError(422, "too_short", "That was too short. Hold the button a little longer and say what has happened.");
  if (durationMs > (config.voice.maxSeconds + 2) * 1000) throw new VoiceError(413, "too_long", `Voice notes can be up to ${config.voice.maxSeconds} seconds.`);
  const bytes = new Uint8Array(await audio.arrayBuffer());
  return { bytes, mime, filename: `note.${ext}`, durationMs, sha256: createHash("sha256").update(bytes).digest("hex"), fields: form };
}

export type TranscribeOutcome =
  | { ok: true; runId: string; text: string; segments: Segment[]; output: Record<string, unknown> }
  | { ok: false; runId: string | null; status: 422 | 502 | 504; code: GateReason | "stt_failed" | "stt_timeout"; message: string; text: string | null };

/**
 * Limits, then speech-to-text, then the gate. Writes exactly one AiRun row per speech-to-text call
 * (feature VOICE_TRANSCRIBE, so it is never confused with an update-generation call). No audio is stored.
 */
export async function transcribeChecked(args: {
  userId: string;
  upload: VoiceUpload;
  prompt: string;
  context: Record<string, string>;
  transcriber: Transcriber;
}): Promise<TranscribeOutcome> {
  const { userId, upload, prompt, context, transcriber } = args;
  const release = acquireVoiceSlot(userId);
  try {
    await checkVoiceLimits(userId, upload.sha256);
    const input = { ...context, sha256: upload.sha256, bytes: upload.bytes.length, mime: upload.mime, durationMs: Math.round(upload.durationMs) };
    const started = Date.now();
    const r = await transcriber({ bytes: upload.bytes, mime: upload.mime, filename: upload.filename }, prompt);
    const latencyMs = Date.now() - started;
    const base = { feature: "VOICE_TRANSCRIBE" as const, model: r.model, userId, latencyMs, input };

    if (!r.ok) {
      const run = await db.aiRun.create({ data: { ...base, status: r.kind, errorMessage: r.error } });
      return { ok: false, runId: run.id, status: r.kind === "TIMEOUT" ? 504 : 502, code: r.kind === "TIMEOUT" ? "stt_timeout" : "stt_failed", message: `Couldn't turn your voice note into text: ${r.error} Retry, or type your note.`, text: null };
    }
    const gate = checkNote(r.text, r.segments);
    const output = { text: r.text, language: r.language, durationSec: r.durationSec, gate: gate.ok ? "passed" : gate.reason };
    const run = await db.aiRun.create({ data: { ...base, status: gate.ok ? "SUCCESS" : "INPUT_REJECTED", output, errorMessage: gate.ok ? null : gate.reason } });
    if (!gate.ok) {
      const keepText = gate.reason === "no_progress" || gate.reason === "too_short";
      return { ok: false, runId: run.id, status: 422, code: gate.reason, message: gate.message, text: keepText ? r.text : null };
    }
    return { ok: true, runId: run.id, text: gate.text, segments: r.segments, output };
  } finally {
    release();
  }
}

export function voiceErrorResponse(e: VoiceError): Response {
  return Response.json({ ok: false, code: e.code, error: e.message }, { status: e.status });
}
