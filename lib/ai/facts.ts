// AI1 fact sheet (Step 5): the ONLY thing the model sees. Built from the same rows as the template
// draft, so the AI narrative and the template are based on the same recorded entries.
// Each fact has an ID the model must cite. Never included: donor contact details, beneficiary data (A9),
// staff contact details. Notes are passed as quoted data, not as instructions (E16).
import type { MilestoneStatusRow } from "@/lib/status";
import { summarise } from "@/lib/status";
import { dbDateKey, formatDate, localDateKey } from "@/lib/freshness";
import { STATUS_LABELS } from "@/lib/validation/common";

export type Fact = { id: string; text: string };
export type FactSheet = { donorName: string; period: string; facts: Fact[]; sourceIds: string[] };

/** Notes are free text from staff: keep them on one line and strip anything that could look like markup. */
function quote(text: string): string {
  return `"${text.replace(/\s+/g, " ").replace(/[<>"]/g, "'").trim()}"`;
}

export function buildFactSheet(input: {
  donorName: string;
  periodStart: Date;
  periodEnd: Date;
  rows: MilestoneStatusRow[];
}): FactSheet {
  const { donorName, periodStart, periodEnd, rows } = input;
  const s = summarise(rows);
  const projectCount = new Set(rows.map((r) => r.project.id)).size;
  const startKey = dbDateKey(periodStart);
  const endKey = dbDateKey(periodEnd);
  const updatedInPeriod = rows.filter((r) => {
    if (!r.latest) return false;
    const k = localDateKey(r.latest.recordedAt);
    return k >= startKey && k <= endKey;
  }).length;

  const facts: Fact[] = [
    {
      id: "S1",
      text:
        `Totals as of ${formatDate(periodEnd)} for ${donorName}: ${projectCount} projects, ${s.total} milestones. ` +
        `${s.COMPLETED} completed, ${s.ON_TRACK} on track, ${s.AT_RISK} at risk, ${s.DELAYED} delayed, ` +
        `${s.NOT_STARTED} not started, ${s.NO_UPDATE} with no update recorded yet.`,
    },
    {
      id: "S2",
      text: `${updatedInPeriod} milestones were updated between ${formatDate(periodStart)} and ${formatDate(periodEnd)}.`,
    },
  ];

  rows.forEach((r, i) => {
    const parts = [
      `Project: ${r.project.name} (${r.project.location}).`,
      `Milestone: ${r.milestone.title}.`,
      `Planned due date: ${formatDate(r.milestone.plannedDueDate)}.`,
    ];
    if (!r.latest) {
      parts.push("Latest status: No update recorded yet.");
    } else {
      parts.push(`Latest status: ${STATUS_LABELS[r.latest.status]}${r.freshness.isOverdue ? " (past its planned due date)" : ""}.`);
      parts.push(`Recorded on ${formatDate(r.latest.recordedAt)}.`);
      if (r.freshness.isStale) parts.push(`No newer update since then (${r.freshness.daysSinceUpdate} days).`);
      parts.push(`Staff note: ${quote(r.latest.note)}.`);
      if (r.latest.activitiesDone) parts.push(`Activities done: ${quote(r.latest.activitiesDone)}.`);
      if (r.latest.expectedCompletionDate) parts.push(`Now expected by ${formatDate(r.latest.expectedCompletionDate)}.`);
    }
    facts.push({ id: `F${i + 1}`, text: parts.join(" ") });
  });

  return {
    donorName,
    period: `${formatDate(periodStart)} to ${formatDate(periodEnd)}`,
    facts,
    sourceIds: rows.flatMap((r) => (r.latest ? [r.latest.id] : [])),
  };
}
