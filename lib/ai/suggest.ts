// AI2: update assistant (plan T18, Step 5). Quick note -> suggested status, note, activities and date.
// Nothing is saved here: the form is pre-filled and the Operations Manager confirms or changes every field.
// Fallback: switch off, timeout, error or failed checks -> no suggestion; the form works exactly as in W1.
// Every call writes one AiRun row (TC22); the outcome is set in suggest-outcome.ts when the update is saved or cleared.
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/access";
import { config } from "@/lib/config";
import { formatDate, localDateKey } from "@/lib/freshness";
import { STATUS_LABELS } from "@/lib/validation/common";
import type { AiRunStatus } from "@/generated/prisma/enums";
import { checkNote } from "@/lib/voice/gate";
import { checkSuggestion } from "./suggest-checks";
import type { SuggestInput, SuggestOutput } from "./suggest-prompt";

export type SuggestResult = {
  runId: string;
  status: AiRunStatus;
  message: string;
  suggestion: SuggestOutput | null;
  problems: string[];
  adjustments: string[];
};

const KEEP = "Fill in the form as usual.";

/** The model call, injected so the check scripts can count calls without a network (E2/E3 no-LLM proofs). */
export type SuggestFn = (input: SuggestInput) => ReturnType<typeof import("./client").suggestUpdateFields>;

export async function runSuggestionWith(suggest: SuggestFn, user: CurrentUser, milestoneId: string, quickNote: string): Promise<SuggestResult> {
  const m = await db.milestone.findUniqueOrThrow({
    where: { id: milestoneId },
    select: {
      title: true,
      plannedDueDate: true,
      progressUpdates: { orderBy: { recordedAt: "desc" }, take: 1, select: { status: true } },
    },
  });
  const now = new Date();
  const todayKey = localDateKey(now);
  const input: SuggestInput = {
    milestoneTitle: m.title,
    lastStatus: m.progressUpdates[0] ? STATUS_LABELS[m.progressUpdates[0].status] : "No update yet",
    plannedDueDate: formatDate(m.plannedDueDate),
    today: todayKey,
    quickNote,
  };
  const base = { feature: "SUGGEST_UPDATE" as const, model: config.ai.model, userId: user.id, input };

  // V11: the same deterministic gate as voice notes, before any model call. Typed or spoken, a note with no
  // progress in it ("hello", "asdf", "testing testing") is refused here and never reaches the model.
  const gate = checkNote(quickNote);
  if (!gate.ok) {
    const run = await db.aiRun.create({ data: { ...base, status: "INPUT_REJECTED", errorMessage: gate.reason } });
    return { runId: run.id, status: "INPUT_REJECTED", message: `${gate.message} ${KEEP}`, suggestion: null, problems: [], adjustments: [] };
  }

  if (!config.ai.enabled) {
    const run = await db.aiRun.create({ data: { ...base, status: "DISABLED" } });
    return { runId: run.id, status: "DISABLED", message: `AI suggestions are switched off. ${KEEP}`, suggestion: null, problems: [], adjustments: [] };
  }

  const started = Date.now();
  const r = await suggest(input);
  const latencyMs = Date.now() - started;

  if (!r.ok) {
    const run = await db.aiRun.create({
      data: { ...base, model: r.model ?? config.ai.model, status: r.kind, latencyMs, inputTokens: r.inputTokens, outputTokens: r.outputTokens, errorMessage: r.error },
    });
    const message = r.kind === "TIMEOUT" ? `AI took too long to reply. ${KEEP}` : `AI couldn't suggest this time (${r.error}) ${KEEP}`;
    return { runId: run.id, status: r.kind, message, suggestion: null, problems: [], adjustments: [] };
  }

  const checked = checkSuggestion(r.data, quickNote, todayKey);
  const status: AiRunStatus = checked.passed ? "SUCCESS" : "FAILED_CHECKS";
  const run = await db.aiRun.create({
    data: {
      ...base,
      model: r.model,
      status,
      latencyMs,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      output: { raw: r.data, suggestion: checked.suggestion, problems: checked.problems, adjustments: checked.adjustments },
    },
  });
  return {
    runId: run.id,
    status,
    message: checked.passed
      ? "Suggestions filled in below. Check every field before saving."
      : `The suggestion didn't pass the checks, so nothing was filled in. ${KEEP}`,
    suggestion: checked.passed ? checked.suggestion : null,
    problems: checked.problems,
    adjustments: checked.adjustments,
  };
}

/** The app's entry point. The model client is loaded only here, so check scripts can import runSuggestionWith alone. */
export async function runSuggestion(user: CurrentUser, milestoneId: string, quickNote: string): Promise<SuggestResult> {
  const { suggestUpdateFields } = await import("./client");
  return runSuggestionWith(suggestUpdateFields, user, milestoneId, quickNote);
}
