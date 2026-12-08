// AI2 run-log outcomes (TC22). Kept apart from suggest.ts so it never loads the model client.
import { db } from "@/lib/db";
import type { SuggestOutput } from "./suggest-prompt";

/**
 * TC22 for AI2: after a save that used a suggestion, record KEPT (saved exactly as suggested) or EDITED.
 * Only the run's owner, only an unresolved SUCCESS run of this feature.
 */
export async function recordSuggestionOutcome(
  userId: string,
  runId: string,
  saved: { status: string; note: string; activitiesDone?: string | null; expectedCompletionDate?: string | null },
) {
  const run = await db.aiRun.findFirst({ where: { id: runId, userId, feature: "SUGGEST_UPDATE", status: "SUCCESS", outcome: null } });
  if (!run) return false;
  const s = (run.output as { suggestion: SuggestOutput }).suggestion;
  const same =
    s.status === saved.status &&
    s.note === saved.note.trim() &&
    (s.activitiesDone ?? "") === (saved.activitiesDone ?? "").trim() &&
    (s.expectedCompletionDate ?? "") === (saved.expectedCompletionDate ?? "");
  await db.aiRun.update({ where: { id: run.id }, data: { outcome: same ? "KEPT" : "EDITED", outcomeAt: new Date() } });
  return true;
}

/** The person cleared the suggestion without saving it. */
export async function discardSuggestion(userId: string, runId: string) {
  const res = await db.aiRun.updateMany({
    where: { id: runId, userId, feature: "SUGGEST_UPDATE", outcome: null },
    data: { outcome: "DISCARDED", outcomeAt: new Date() },
  });
  return res.count === 1;
}
