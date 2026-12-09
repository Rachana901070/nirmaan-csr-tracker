// Milestone history (plan T19, S-3): one timeline over data that already exists (S1 append-only).
//   - every progress update, newest first, with corrections linked both ways (E2)
//   - every change to the milestone plan (title, due date) from the audit trail (W3)
// Nothing here writes; nothing is ever edited or deleted.
import { PROGRAM_SELECT } from "@/lib/hierarchy/types";
import { db } from "@/lib/db";
import type { MilestoneStatus } from "@/generated/prisma/enums";

export type UpdateEvent = {
  kind: "update";
  id: string;
  at: Date;
  by: string;
  status: MilestoneStatus;
  note: string;
  activitiesDone: string | null;
  expectedCompletionDate: Date | null;
  aiAssisted: boolean;
  /** This entry corrects an earlier one. */
  corrects: { at: Date; reason: string | null } | null;
  /** A later entry corrected this one. */
  correctedAt: Date | null;
  /** Photos attached to this update (Task 19e). Shown only to people allowed to see them. */
  evidence: { id: string; caption: string }[];
};

export type PlanEvent = {
  kind: "plan";
  id: string;
  at: Date;
  by: string;
  action: "create" | "update";
  changes: { field: string; from: string | null; to: string | null }[];
};

export type HistoryEvent = UpdateEvent | PlanEvent;

const FIELD_LABELS: Record<string, string> = { title: "Title", plannedDueDate: "Planned due date" };

const asText = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export async function getMilestoneHistory(milestoneId: string) {
  const milestone = await db.milestone.findUnique({
    where: { id: milestoneId },
    select: {
      id: true,
      title: true,
      plannedDueDate: true,
      project: { select: { id: true, name: true, location: true, operationsManagerId: true, program: PROGRAM_SELECT } },
      progressUpdates: {
        orderBy: { recordedAt: "desc" },
        select: {
          id: true,
          recordedAt: true,
          status: true,
          note: true,
          activitiesDone: true,
          expectedCompletionDate: true,
          aiAssisted: true,
          correctionReason: true,
          recordedBy: { select: { name: true } },
          corrects: { select: { recordedAt: true } },
          correctedBy: { select: { recordedAt: true }, orderBy: { recordedAt: "asc" }, take: 1 },
          evidence: { select: { id: true, caption: true }, orderBy: { uploadedAt: "asc" } },
        },
      },
    },
  });
  if (!milestone) return null;

  const audit = await db.auditLog.findMany({
    where: { entityType: "Milestone", entityId: milestoneId },
    orderBy: { createdAt: "desc" },
    select: { id: true, action: true, createdAt: true, before: true, after: true, actor: { select: { name: true } } },
  });

  const updates: UpdateEvent[] = milestone.progressUpdates.map((u) => ({
    kind: "update",
    id: u.id,
    at: u.recordedAt,
    by: u.recordedBy.name,
    status: u.status,
    note: u.note,
    activitiesDone: u.activitiesDone,
    expectedCompletionDate: u.expectedCompletionDate,
    aiAssisted: u.aiAssisted,
    corrects: u.corrects ? { at: u.corrects.recordedAt, reason: u.correctionReason } : null,
    correctedAt: u.correctedBy[0]?.recordedAt ?? null,
    evidence: u.evidence,
  }));

  const plan: PlanEvent[] = audit
    .filter((a) => a.action === "create" || a.action === "update")
    .map((a) => {
      const before = (a.before ?? {}) as Record<string, unknown>;
      const after = (a.after ?? {}) as Record<string, unknown>;
      const changes = Object.keys(FIELD_LABELS)
        .filter((k) => k in after)
        .map((k) => ({ field: FIELD_LABELS[k], from: a.action === "create" ? null : asText(before[k]), to: asText(after[k]) }));
      return { kind: "plan" as const, id: a.id, at: a.createdAt, by: a.actor?.name ?? "System", action: a.action as "create" | "update", changes };
    });

  const events: HistoryEvent[] = [...updates, ...plan].sort((x, y) => y.at.getTime() - x.at.getTime());
  return { milestone, events, updateCount: updates.length, correctionCount: updates.filter((u) => u.corrects).length };
}
