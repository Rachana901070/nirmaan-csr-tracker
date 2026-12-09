// Latest status per milestone (S1: current status = newest progress update; nothing is overwritten).
// Used by the Ops home (T7), the status view (T9) and donor-update generation (T10).
import { db } from "@/lib/db";
import type { MilestoneStatus, Prisma } from "@/generated/prisma/client";
import { getFreshness, type Freshness } from "@/lib/freshness";
import { PROGRAM_SELECT, type ProgramRef } from "@/lib/hierarchy/types";

export type MilestoneStatusFilter = {
  projectId?: string;
  /** Only milestones of projects this donor funds (A4). */
  donorId?: string;
  /** Only milestones of projects assigned to this Operations Manager. */
  operationsManagerId?: string;
  /** Hierarchy filters (verticals plan, section 8): ids, already resolved from URL slugs. */
  verticalId?: string;
  programId?: string;
  /** Leave out projects that are on hold or completed. Default true. */
  activeProjectsOnly?: boolean;
};

export type MilestoneStatusRow = {
  /** plannedActivities: set by Partnerships (ms-7); read-only for everyone else. */
  milestone: { id: string; title: string; sortOrder: number; plannedDueDate: Date; plannedActivities: string[] };
  project: { id: string; name: string; program: ProgramRef; location: string; operationsManagerName: string };
  latest: {
    id: string;
    status: MilestoneStatus;
    note: string;
    activitiesDone: string | null;
    expectedCompletionDate: Date | null;
    recordedAt: Date;
    recordedByName: string;
    isCorrection: boolean;
    /** Photos on this update (Task 19e). Pages decide whether the viewer may see them. */
    evidence: { id: string; caption: string }[];
  } | null;
  freshness: Freshness;
};

export async function getMilestoneStatuses(
  filter: MilestoneStatusFilter = {},
  now: Date = new Date(),
): Promise<MilestoneStatusRow[]> {
  const projectWhere: Prisma.ProjectWhereInput = {
    ...(filter.projectId ? { id: filter.projectId } : {}),
    ...(filter.operationsManagerId ? { operationsManagerId: filter.operationsManagerId } : {}),
    ...(filter.donorId ? { donors: { some: { donorId: filter.donorId } } } : {}),
    ...(filter.programId ? { programId: filter.programId } : filter.verticalId ? { program: { verticalId: filter.verticalId } } : {}),
    ...(filter.activeProjectsOnly === false ? {} : { state: "ACTIVE" }),
  };

  const milestones = await db.milestone.findMany({
    where: { project: projectWhere },
    orderBy: [{ project: { name: "asc" } }, { sortOrder: "asc" }],
    select: {
      id: true,
      title: true,
      sortOrder: true,
      plannedDueDate: true,
      plannedActivities: true,
      project: {
        select: { id: true, name: true, program: PROGRAM_SELECT, location: true, operationsManager: { select: { name: true } } },
      },
      // Newest entry only; uses the (milestoneId, recordedAt desc) index.
      progressUpdates: {
        orderBy: { recordedAt: "desc" },
        take: 1,
        select: {
          id: true,
          status: true,
          note: true,
          activitiesDone: true,
          expectedCompletionDate: true,
          recordedAt: true,
          correctsId: true,
          recordedBy: { select: { name: true } },
          evidence: { select: { id: true, caption: true }, orderBy: { uploadedAt: "asc" } },
        },
      },
    },
  });

  return milestones.map((m) => {
    const u = m.progressUpdates[0];
    const latest = u
      ? {
          id: u.id,
          status: u.status,
          note: u.note,
          activitiesDone: u.activitiesDone,
          expectedCompletionDate: u.expectedCompletionDate,
          recordedAt: u.recordedAt,
          recordedByName: u.recordedBy.name,
          isCorrection: u.correctsId !== null,
          evidence: u.evidence,
        }
      : null;
    return {
      milestone: { id: m.id, title: m.title, sortOrder: m.sortOrder, plannedDueDate: m.plannedDueDate, plannedActivities: m.plannedActivities },
      project: {
        id: m.project.id,
        name: m.project.name,
        program: m.project.program,
        location: m.project.location,
        operationsManagerName: m.project.operationsManager.name,
      },
      latest,
      freshness: getFreshness({ plannedDueDate: m.plannedDueDate, latest }, now),
    };
  });
}

/**
 * Statuses an Operations Manager recorded as a warning. Decision ops-2 (My milestones redesign): these count as
 * "Needs attention" whatever the due date. To go back to the date-only rule, make this list empty.
 */
export const WARNING_STATUSES: readonly MilestoneStatus[] = ["AT_RISK", "DELAYED"];

const hasWarning = (r: MilestoneStatusRow) => !!r.latest && WARNING_STATUSES.includes(r.latest.status);

/** Ops home "Needs attention": overdue, stale (T16), due soon, or marked At risk / Delayed. Completed never needs attention. */
export function needsAttention(r: MilestoneStatusRow): boolean {
  return r.latest?.status !== "COMPLETED" && (r.freshness.isOverdue || r.freshness.isStale || r.freshness.isDueSoon || hasWarning(r));
}

/** Rank used by sortForOpsHome: overdue, due soon, stale, At risk / Delayed, the rest, completed last. */
export function opsRank(r: MilestoneStatusRow): number {
  if (r.latest?.status === "COMPLETED") return 5;
  if (r.freshness.isOverdue) return 0;
  if (r.freshness.isDueSoon) return 1;
  if (r.freshness.isStale) return 2;
  return hasWarning(r) ? 3 : 4;
}

/** Ops home order (Frontend plan: "due and overdue at the top"): by rank, then soonest due, then plan order. */
export function sortForOpsHome(rows: MilestoneStatusRow[]): MilestoneStatusRow[] {
  return [...rows].sort(
    (a, b) => opsRank(a) - opsRank(b) || a.freshness.dueInDays - b.freshness.dueInDays || a.milestone.sortOrder - b.milestone.sortOrder,
  );
}

export type StatusSummary = Record<MilestoneStatus | "NO_UPDATE", number> & { stale: number; overdue: number; total: number };

/** Counts for headers and donor-update summaries. */
export function summarise(rows: MilestoneStatusRow[]): StatusSummary {
  const s: StatusSummary = {
    NOT_STARTED: 0, ON_TRACK: 0, AT_RISK: 0, DELAYED: 0, COMPLETED: 0, NO_UPDATE: 0, stale: 0, overdue: 0, total: rows.length,
  };
  for (const r of rows) {
    s[r.latest?.status ?? "NO_UPDATE"]++;
    if (r.freshness.isStale) s.stale++;
    if (r.freshness.isOverdue) s.overdue++;
  }
  return s;
}
