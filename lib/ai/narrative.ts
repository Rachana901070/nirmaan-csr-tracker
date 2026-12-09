// AI1: AI drafts the donor-update narrative (plan T14, Step 5).
// Flow: fact sheet -> one model call -> deterministic checks -> run log row -> result for the review screen.
// The template draft stays in place unless the person presses "Use this draft" (applyAiDraft).
// Fallback to the template (no change to the update) when: switch off (TC18), timeout (TC19),
// error, or any sentence failing the checks (TC20, TC21). Every call writes one AiRun row (TC22).
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/access";
import { AccessError, ConflictError } from "@/lib/errors";
import { config } from "@/lib/config";
import { getMilestoneStatuses } from "@/lib/status";
import type { AiRunStatus } from "@/generated/prisma/enums";
import { buildFactSheet, type Fact } from "./facts";
import { checkSentences, type CheckedSentence } from "./checks";
import { renderNarrative } from "./render";
import { draftNarrative, draftReportNarrative } from "./client";
import { asReportContent, type ReportContent } from "@/lib/donor-update/report-types";
import { reportPlainText } from "@/lib/donor-update/report";
import { buildReportFacts, checkReportSentences, narrativesFrom } from "./report-narrative";

export type NarrativeResult = {
  runId: string;
  status: AiRunStatus;
  /** Shown to the person. Always says what happens to the template draft. */
  message: string;
  facts: Fact[];
  sentences: CheckedSentence[];
  /** Text that "Use this draft" would put in the update. Only when status is SUCCESS. */
  body: string | null;
  /** Visual reports (R8): section key -> heading shown with each sentence (Overview, project names). */
  sectionNames?: Record<string, string>;
};

const KEEP = "The update text is unchanged.";

export async function runNarrative(user: CurrentUser, donorUpdateId: string, version: number): Promise<NarrativeResult> {
  const du = await db.donorUpdate.findUnique({ where: { id: donorUpdateId }, include: { donor: { select: { name: true } } } });
  if (!du) throw new AccessError(404, "Donor update not found.");
  if (du.status === "SENT") throw new ConflictError("This update was already sent and can't be changed.");
  if (du.version !== version) throw new ConflictError("This donor update was changed somewhere else. Reload to see the latest.");

  const content = asReportContent(du.content);
  if (content) return runReportNarrative(user, du.id, content);

  // Same rows as the template (E11: this donor's linked, active projects only).
  const rows = await getMilestoneStatuses({ donorId: du.donorId });
  const sheet = buildFactSheet({ donorName: du.donor.name, periodStart: du.periodStart, periodEnd: du.periodEnd, rows });
  const base = { feature: "DONOR_NARRATIVE" as const, model: config.ai.model, userId: user.id, donorUpdateId: du.id, input: { facts: sheet.facts } };

  // TC18: switch off -> no call, template stays, no error shown.
  if (!config.ai.enabled) {
    const run = await db.aiRun.create({ data: { ...base, status: "DISABLED" } });
    return { runId: run.id, status: "DISABLED", message: `AI drafting is switched off. ${KEEP}`, facts: sheet.facts, sentences: [], body: null };
  }

  const started = Date.now();
  const result = await draftNarrative(sheet);
  const latencyMs = Date.now() - started;

  if (!result.ok) {
    const run = await db.aiRun.create({
      data: {
        ...base,
        model: result.model ?? config.ai.model,
        status: result.kind,
        latencyMs,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        errorMessage: result.error,
      },
    });
    const message = result.kind === "TIMEOUT" ? `AI took too long to reply. ${KEEP}` : `AI couldn't draft this time (${result.error}) ${KEEP}`;
    return { runId: run.id, status: result.kind, message, facts: sheet.facts, sentences: [], body: null };
  }

  const checked = checkSentences(result.sentences, sheet.facts);
  const status: AiRunStatus = checked.passed ? "SUCCESS" : "FAILED_CHECKS";
  const body = checked.passed ? renderNarrative(checked.sentences) : null;
  const run = await db.aiRun.create({
    data: {
      ...base,
      model: result.model,
      status,
      latencyMs,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      output: { sentences: checked.sentences, body, sourceIds: sheet.sourceIds },
    },
  });
  const failed = checked.sentences.filter((s) => s.problems.length).length;
  return {
    runId: run.id,
    status,
    message: checked.passed
      ? "AI's draft passed the checks. Read it, then use it or discard it."
      : checked.sentences.length === 0
        ? `AI returned no sentences. ${KEEP}`
        : `${failed} of ${checked.sentences.length} sentences failed the checks, so this draft can't be used. ${KEEP}`,
    facts: sheet.facts,
    sentences: checked.sentences,
    body,
  };
}

/**
 * Draft with AI for a visual report (R8): facts from the stored snapshot, one narrative per section, per-project checks.
 * Same fallbacks as AI1: switched off, timeout, error or any failing sentence leaves the report unchanged.
 */
async function runReportNarrative(user: CurrentUser, donorUpdateId: string, content: ReportContent): Promise<NarrativeResult> {
  const sheet = buildReportFacts(content);
  const sectionNames = Object.fromEntries(sheet.sections.map((s) => [s.key, s.name]));
  const base = { feature: "DONOR_NARRATIVE" as const, model: config.ai.model, userId: user.id, donorUpdateId, input: { facts: sheet.facts } };
  const KEEP_REPORT = "The report wording is unchanged.";

  if (!config.ai.enabled) {
    const run = await db.aiRun.create({ data: { ...base, status: "DISABLED" } });
    return { runId: run.id, status: "DISABLED", message: `AI drafting is switched off. ${KEEP_REPORT}`, facts: sheet.facts, sentences: [], body: null, sectionNames };
  }

  const started = Date.now();
  const result = await draftReportNarrative(sheet);
  const latencyMs = Date.now() - started;
  if (!result.ok) {
    const run = await db.aiRun.create({
      data: { ...base, model: result.model ?? config.ai.model, status: result.kind, latencyMs, inputTokens: result.inputTokens, outputTokens: result.outputTokens, errorMessage: result.error },
    });
    const message = result.kind === "TIMEOUT" ? `AI took too long to reply. ${KEEP_REPORT}` : `AI couldn't draft this time (${result.error}) ${KEEP_REPORT}`;
    return { runId: run.id, status: result.kind, message, facts: sheet.facts, sentences: [], body: null, sectionNames };
  }

  const checked = checkReportSentences(result.sentences, sheet);
  const status: AiRunStatus = checked.passed ? "SUCCESS" : "FAILED_CHECKS";
  const wording = checked.passed ? narrativesFrom(checked.sentences, content) : null;
  const body = wording
    ? reportPlainText({ ...content, intro: wording.intro, projects: content.projects.map((p) => ({ ...p, narrative: wording.narratives[p.id] || p.narrative })) })
    : null;
  const run = await db.aiRun.create({
    data: {
      ...base, model: result.model, status, latencyMs, inputTokens: result.inputTokens, outputTokens: result.outputTokens,
      output: { sentences: checked.sentences, body, sourceIds: [], ...(wording ?? {}) },
    },
  });
  const failed = checked.sentences.filter((s) => s.problems.length).length;
  return {
    runId: run.id,
    status,
    message: checked.passed
      ? "AI's wording passed the checks. Read it, then use it or discard it. Figures and tables stay as they are."
      : checked.sentences.length === 0
        ? `AI returned no sentences. ${KEEP_REPORT}`
        : checked.missing.length
          ? `AI left out ${checked.missing.join(", ")}, so this draft can't be used. ${KEEP_REPORT}`
          : `${failed} of ${checked.sentences.length} sentences failed the checks, so this draft can't be used. ${KEEP_REPORT}`,
    facts: sheet.facts,
    sentences: checked.sentences,
    body,
    sectionNames,
  };
}
