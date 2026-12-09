// POST /api/voice/match: E3 Quick voice update. Finds the project and milestone a note is about, without an LLM (V7).
//   multipart (audio, durationMs)  -> speech-to-text, gate, match
//   JSON { text }                  -> gate and match only, for text the person edited (no external call)
// Operations Managers only, and only their own projects can match (lib/voice/candidates.ts). Saves nothing:
// the person confirms, then the existing update form and save route do the rest with their own checks.
import { z } from "zod";
import { apiError, requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/validation";
import { loadCandidates } from "@/lib/voice/candidates";
import { matchNote, outcomeMessage } from "@/lib/voice/match";
import { VoiceError } from "@/lib/voice/limits";
import { pickTranscriber } from "@/lib/voice/transcribe";
import { assertVoiceEnabled, readVoiceUpload, transcribeChecked, voiceErrorResponse } from "@/lib/voice/upload";
import { vocabularyPrompt } from "@/lib/voice/vocabulary";

export const maxDuration = 30;

const textSchema = z.object({ text: z.string().trim().min(1, "Say or type a note first.").max(1000, "Keep the note under 1,000 characters.") });

export async function POST(request: Request) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER");
    assertVoiceEnabled();
    const candidates = await loadCandidates(user.id);
    const active = candidates.filter((p) => p.state === "ACTIVE");

    if ((request.headers.get("content-type") ?? "").includes("application/json")) {
      const { text } = await parseJson(request, textSchema);
      const outcome = matchNote(text, candidates);
      return Response.json({ ok: true, text, outcome, message: outcomeMessage(outcome) });
    }

    if (active.length === 0) throw new VoiceError(422, "no_projects", "You have no active projects to update.");
    const upload = await readVoiceUpload(request);
    const r = await transcribeChecked({ userId: user.id, upload, prompt: vocabularyPrompt(active), context: { mode: "match" }, transcriber: pickTranscriber() });
    if (!r.ok) return Response.json({ ok: false, code: r.code, error: r.message, text: r.text }, { status: r.status });

    const outcome = matchNote(r.text, candidates, r.segments);
    await db.aiRun.update({ where: { id: r.runId }, data: { output: { ...r.output, match: outcome.kind } } });
    return Response.json({ ok: true, text: r.text, outcome, message: outcomeMessage(outcome) });
  } catch (error) {
    if (error instanceof VoiceError) return voiceErrorResponse(error);
    return apiError(error);
  }
}
