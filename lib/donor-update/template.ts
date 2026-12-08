// Builds a donor update draft from the record (plan T10). Pure function: same facts in, same text out.
// Template sections are the agreed demo placeholders (Step 8): Summary, Progress by project,
// Delayed or at risk, Next steps. Text format: "## " section, "### " project, "- " bullet, plain lines.
// Only facts from the record are used; nothing is invented. Donor contact details are never included.
import type { MilestoneStatusRow } from "@/lib/status";
import { summarise } from "@/lib/status";
import { dbDateKey, formatDate, localDateKey } from "@/lib/freshness";
import { STATUS_LABELS } from "@/lib/validation/common";

export const TEMPLATE_SECTIONS = ["Summary", "Progress by project", "Delayed or at risk", "Next steps"] as const;

export type DonorUpdateDraft = {
  title: string;
  body: string;
  /** Progress-update entries the text was built from (DonorUpdateSource rows). */
  sourceIds: string[];
};

type Input = {
  donorName: string;
  periodStart: Date; // @db.Date values (UTC midnight)
  periodEnd: Date;
  rows: MilestoneStatusRow[]; // already filtered to this donor's active projects
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function buildDonorUpdate({ donorName, periodStart, periodEnd, rows }: Input): DonorUpdateDraft {
  const s = summarise(rows);
  const projects = groupByProject(rows);
  const startKey = dbDateKey(periodStart);
  const endKey = dbDateKey(periodEnd);
  const updatedInPeriod = rows.filter((r) => {
    if (!r.latest) return false;
    const k = localDateKey(r.latest.recordedAt); // India date of the update (E8)
    return k >= startKey && k <= endKey;
  }).length;

  const lines: string[] = [];

  // ---- Summary
  lines.push("## Summary");
  lines.push(
    `${donorName} supports ${plural(projects.length, "project")} with ${plural(s.total, "milestone")}. ` +
      `As of ${formatDate(periodEnd)}: ${s.COMPLETED} completed, ${s.ON_TRACK} on track, ${s.AT_RISK} at risk, ` +
      `${s.DELAYED} delayed, ${s.NOT_STARTED} not started` +
      (s.NO_UPDATE ? `, and ${s.NO_UPDATE} with no update recorded yet.` : "."),
  );
  lines.push(
    `${plural(updatedInPeriod, "milestone")} ${updatedInPeriod === 1 ? "was" : "were"} updated between ${formatDate(periodStart)} and ${formatDate(periodEnd)}.`,
  );

  // ---- Progress by project
  lines.push("", "## Progress by project");
  for (const p of projects) {
    lines.push("", `### ${p.name} (${p.location})`);
    for (const r of p.rows) lines.push(`- ${milestoneLine(r)}`);
  }

  // ---- Delayed or at risk
  lines.push("", "## Delayed or at risk");
  const concerns = rows.filter((r) => r.latest?.status === "DELAYED" || r.latest?.status === "AT_RISK" || r.freshness.isOverdue);
  if (concerns.length === 0) {
    lines.push("None. Every milestone is on track, not yet started or completed.");
  } else {
    for (const r of concerns) {
      const status = r.latest ? STATUS_LABELS[r.latest.status] : "No update yet";
      const parts = [`${r.milestone.title} (${r.project.name}): ${status}`, `planned for ${formatDate(r.milestone.plannedDueDate)}`];
      if (r.freshness.isOverdue) parts.push("overdue");
      if (r.latest?.expectedCompletionDate) parts.push(`now expected by ${formatDate(r.latest.expectedCompletionDate)}`);
      lines.push(`- ${parts.join(", ")}.${r.latest ? ` ${ensureFullStop(r.latest.note)}` : ""}`);
    }
  }

  // ---- Next steps: open milestones, soonest first (delayed ones by their expected date)
  lines.push("", "## Next steps");
  const open = rows
    .filter((r) => r.latest?.status !== "COMPLETED")
    .map((r) => ({ r, date: r.latest?.expectedCompletionDate ?? r.milestone.plannedDueDate }))
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, 5);
  if (open.length === 0) {
    lines.push("All milestones for these projects are completed.");
  } else {
    for (const { r, date } of open) {
      lines.push(`- ${r.milestone.title} (${r.project.name}): ${r.latest?.expectedCompletionDate ? "expected by" : "due"} ${formatDate(date)}.`);
    }
  }

  return {
    title: `Progress update for ${donorName}: ${formatDate(periodStart)} to ${formatDate(periodEnd)}`,
    body: lines.join("\n"),
    sourceIds: rows.flatMap((r) => (r.latest ? [r.latest.id] : [])),
  };
}

function milestoneLine(r: MilestoneStatusRow): string {
  if (!r.latest) return `${r.milestone.title}: No update yet (planned for ${formatDate(r.milestone.plannedDueDate)}).`;
  const status = STATUS_LABELS[r.latest.status];
  const extra = r.freshness.isOverdue ? ", overdue" : "";
  return `${r.milestone.title}: ${status}${extra}. ${ensureFullStop(r.latest.note)} (Updated ${formatDate(r.latest.recordedAt)}.)`;
}

function ensureFullStop(text: string): string {
  const t = text.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

function groupByProject(rows: MilestoneStatusRow[]) {
  const map = new Map<string, { name: string; location: string; rows: MilestoneStatusRow[] }>();
  for (const r of rows) {
    const g = map.get(r.project.id) ?? { name: r.project.name, location: r.project.location, rows: [] };
    g.rows.push(r);
    map.set(r.project.id, g);
  }
  return [...map.values()];
}