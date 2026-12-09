// POST /api/voice/transcribe (multipart: audio, durationMs, milestoneId): E2 voice note on the update page.
// The assigned Operations Manager only, same check as saving an update. Returns English text for the quick-note
// box; saves nothing but the AiRun log row. Audio is held in memory for the call and dropped (V4).
import { apiError, requireMilestoneRecorder, requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { assertVoiceEnabled, readVoiceUpload, transcribeChecked, voiceErrorResponse } from "@/lib/voice/upload";
import { VoiceError } from "@/lib/voice/limits";
import { pickTranscriber } from "@/lib/voice/transcribe";
import { vocabularyPrompt } from "@/lib/voice/vocabulary";

export const maxDuration = 30; // the speech-to-text call itself stops at 15 s (VOICE_TIMEOUT_MS)

export async function POST(request: Request) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER");
    assertVoiceEnabled();
    const upload = await readVoiceUpload(request);
    const milestoneId = String(upload.fields.get("milestoneId") ?? "");
    if (!milestoneId) throw new VoiceError(400, "bad_request", "Missing milestone.");
    const { projectId } = await requireMilestoneRecorder(user, milestoneId);

    const project = await db.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { name: true, location: true, milestones: { select: { title: true }, orderBy: { sortOrder: "asc" } } },
    });
    const r = await transcribeChecked({
      userId: user.id,
      upload,
      prompt: vocabularyPrompt([project]),
      context: { mode: "note", milestoneId },
      transcriber: pickTranscriber(),
    });
    if (!r.ok) return Response.json({ ok: false, code: r.code, error: r.message, text: r.text }, { status: r.status });
    return Response.json({ ok: true, text: r.text });
  } catch (error) {
    if (error instanceof VoiceError) return voiceErrorResponse(error);
    return apiError(error);
  }
}
