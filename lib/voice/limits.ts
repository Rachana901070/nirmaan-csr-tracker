// Voice notes (V6): cost and abuse limits, checked on the server before any speech-to-text call.
// Counted from AiRun rows (one per speech-to-text call), so they hold across Vercel instances with no new
// infrastructure. The one-at-a-time guard is per server instance; the counted limits are the real cap.
import { db } from "@/lib/db";
import { config } from "@/lib/config";

export class VoiceError extends Error {
  constructor(
    public status: 400 | 403 | 409 | 413 | 415 | 422 | 429 | 503,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const inFlight = new Set<string>();

/** Rate limits and the duplicate guard. Throws VoiceError(429 or 409) when the call must not happen. */
export async function checkVoiceLimits(userId: string, sha256: string, now = new Date()): Promise<void> {
  const since5 = new Date(now.getTime() - 5 * 60_000);
  const sinceDay = new Date(now.getTime() - 24 * 3_600_000);
  const base = { feature: "VOICE_TRANSCRIBE" as const, userId };
  const [last5, lastDay, dup] = await Promise.all([
    db.aiRun.count({ where: { ...base, createdAt: { gte: since5 } } }),
    db.aiRun.count({ where: { ...base, createdAt: { gte: sinceDay } } }),
    db.aiRun.count({ where: { ...base, createdAt: { gte: new Date(now.getTime() - 30_000) }, status: { in: ["SUCCESS", "INPUT_REJECTED"] }, input: { path: ["sha256"], equals: sha256 } } }),
  ]);
  // A retry after a failed call (timeout, 5xx) may resend the same audio; only a completed call counts as a duplicate.
  if (dup > 0) throw new VoiceError(409, "duplicate", "This recording was just sent. Record a new note, or edit the text.");
  if (last5 >= config.voice.limitPer5Min) throw new VoiceError(429, "rate_limited", `You've sent ${config.voice.limitPer5Min} voice notes in 5 minutes. Wait a few minutes, or type your note.`);
  if (lastDay >= config.voice.limitPerDay) throw new VoiceError(429, "daily_limit", `You've reached today's limit of ${config.voice.limitPerDay} voice notes. Type your note instead.`);
}

/** One voice request at a time per person. Returns a release function. */
export function acquireVoiceSlot(userId: string): () => void {
  if (inFlight.has(userId)) throw new VoiceError(409, "busy", "A voice note is already being processed. Wait for it to finish.");
  inFlight.add(userId);
  return () => inFlight.delete(userId);
}
