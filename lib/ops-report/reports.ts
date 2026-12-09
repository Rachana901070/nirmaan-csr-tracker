// Operations Manager reports on the server (portal refinements, sections 9 to 13; decision O1).
// No "server-only" import, so the check scripts can load it; it reads the database, so only server code imports it.
// Access rules, checked here on every request and never only in the interface:
//   - only an Operations Manager can generate one, and only for projects assigned to them right now;
//   - a report, its PDF page, its evidence workbook and its package open only for the manager who generated it. Anyone
//     else gets the same "not found" as for a report that doesn't exist, so IDs can't be probed;
//   - generating and downloading only read records. Nothing here writes to projects, milestones or progress updates.
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { AccessError, type CurrentUser } from "@/lib/access";
import { ValidationError } from "@/lib/validation";
import { toDbDate } from "@/lib/validation/common";
import { opsReportCreateSchema } from "@/lib/validation/ops-report";
import { reportMoment } from "@/lib/donor-update/scope";
import { buildOpsReport, makeReference, type OpsSourceProject } from "./build";
import { asOpsEvidence, asOpsReportContent, type OpsEvidence, type OpsReportContent } from "./types";

export const OPS_REPORTS_PER_HOUR = 30;

export type AssignedProject = { id: string; name: string; vertical: string; program: string; location: string; state: string; milestones: number };

/** Projects assigned to this manager that a report can cover: not archived, with at least one milestone. */
export async function assignedProjects(userId: string): Promise<AssignedProject[]> {
  const rows = await db.project.findMany({
    where: { operationsManagerId: userId, state: { not: "ARCHIVED" } },
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, location: true, state: true,
      program: { select: { name: true, vertical: { select: { name: true } } } },
      _count: { select: { milestones: true } },
    },
  });
  return rows.map((p) => ({ id: p.id, name: p.name, vertical: p.program.vertical.name, program: p.program.name, location: p.location, state: p.state, milestones: p._count.milestones }));
}

/** The project IDs for a request. Anything not assigned to this manager is refused with a field error, never dropped. */
export async function resolveOpsScope(user: CurrentUser, input: { allAssigned: boolean; projectIds: string[] }): Promise<string[]> {
  const mine = await assignedProjects(user.id);
  const usable = mine.filter((p) => p.milestones > 0);
  if (input.allAssigned) {
    if (usable.length === 0) throw new ValidationError({ projectIds: ["None of your projects has milestones yet, so there is nothing to report."] });
    return usable.map((p) => p.id);
  }
  const ids = [...new Set(input.projectIds)];
  const allowed = new Map(mine.map((p) => [p.id, p]));
  const outside = ids.filter((id) => !allowed.has(id));
  if (outside.length) {
    throw new ValidationError({ projectIds: [`${outside.length === 1 ? "One chosen project isn't" : `${outside.length} chosen projects aren't`} assigned to you. Reload and choose again.`] });
  }
  const withMilestones = ids.filter((id) => allowed.get(id)!.milestones > 0);
  if (withMilestones.length === 0) throw new ValidationError({ projectIds: ["The chosen projects have no milestones yet, so there is nothing to report."] });
  return withMilestones.sort((a, b) => allowed.get(a)!.name.localeCompare(allowed.get(b)!.name));
}

/** Reads the records for these projects, saved up to `upTo`. Read only. */
export async function loadOpsSources(projectIds: string[], upTo: Date): Promise<OpsSourceProject[]> {
  const rows = await db.project.findMany({
    where: { id: { in: projectIds } },
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, location: true, startDate: true, endDate: true, state: true,
      operationsManager: { select: { name: true } },
      program: { select: { name: true, vertical: { select: { name: true } } } },
      milestones: {
        select: {
          id: true, title: true, sortOrder: true, plannedDueDate: true, plannedActivities: true, createdAt: true,
          progressUpdates: {
            where: { recordedAt: { lte: upTo } },
            orderBy: { recordedAt: "asc" },
            select: {
              id: true, status: true, note: true, activitiesDone: true, expectedCompletionDate: true, recordedAt: true,
              recordedById: true, recordedBy: { select: { name: true } }, aiAssisted: true, correctsId: true, correctionReason: true,
              evidence: {
                where: { uploadedAt: { lte: upTo } },
                orderBy: { uploadedAt: "asc" },
                select: { id: true, caption: true, width: true, height: true, consentConfirmed: true, uploadedAt: true, uploadedBy: { select: { name: true } } },
              },
            },
          },
        },
      },
    },
  });
  return rows.map((p) => ({
    id: p.id, name: p.name, location: p.location, startDate: p.startDate, endDate: p.endDate, state: p.state,
    verticalName: p.program.vertical.name, programName: p.program.name, operationsManagerName: p.operationsManager.name,
    milestones: p.milestones.map((m) => ({
      id: m.id, title: m.title, sortOrder: m.sortOrder, plannedDueDate: m.plannedDueDate, plannedActivities: m.plannedActivities, createdAt: m.createdAt,
      updates: m.progressUpdates.map((u) => ({
        id: u.id, status: u.status, note: u.note, activitiesDone: u.activitiesDone, expectedCompletionDate: u.expectedCompletionDate,
        recordedAt: u.recordedAt, recordedById: u.recordedById, recordedByName: u.recordedBy.name, aiAssisted: u.aiAssisted,
        correctsId: u.correctsId, correctionReason: u.correctionReason,
      })),
      photos: m.progressUpdates.flatMap((u) => u.evidence.map((e) => ({
        id: e.id, progressUpdateId: u.id, caption: e.caption, width: e.width, height: e.height, consentConfirmed: e.consentConfirmed,
        uploadedAt: e.uploadedAt, uploadedByName: e.uploadedBy?.name ?? null,
      }))),
    })),
  }));
}

/** Generates, freezes and saves a report. Returns its id. */
export async function generateOpsReport(user: CurrentUser, raw: unknown): Promise<{ id: string; reference: string }> {
  if (user.role !== "OPERATIONS_MANAGER") throw new AccessError(403, "Only Operations Managers can generate project reports.");
  const parsed = opsReportCreateSchema.safeParse(raw);
  if (!parsed.success) {
    const fe: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) (fe[String(issue.path[0] ?? "form")] ??= []).push(issue.message);
    throw new ValidationError(fe);
  }
  const input = parsed.data;
  // A light limit, so a script can't fill the table: 30 reports per manager per hour.
  const recent = await db.opsReport.count({ where: { ownerId: user.id, generatedAt: { gte: new Date(Date.now() - 3_600_000) } } });
  if (recent >= OPS_REPORTS_PER_HOUR) throw new AccessError(429, "You've generated a lot of reports in the last hour. Please wait a little and try again.");
  const projectIds = await resolveOpsScope(user, input);
  const periodStart = toDbDate(input.periodStart);
  const periodEnd = toDbDate(input.periodEnd);
  const generatedAt = new Date();
  const cutoff = reportMoment(periodEnd, generatedAt);
  const sources = await loadOpsSources(projectIds, generatedAt);

  // The id is made first so the reference can be built from it and stored in the same insert.
  const id = `r${randomBytes(12).toString("hex")}`;
  const reference = makeReference(id, generatedAt);
  const built = buildOpsReport({ reference, ownerName: user.name, periodStart, periodEnd, allAssigned: input.allAssigned, projects: sources, cutoff, generatedAt });
  await db.opsReport.create({
    data: {
      id, reference, ownerId: user.id, periodStart, periodEnd, allAssigned: input.allAssigned,
      projectIds: built.content.projects.map((p) => p.id), dataCutoff: cutoff, generatedAt,
      content: built.content as object, evidence: built.evidence as object,
    },
  });
  return { id, reference };
}

export type StoredOpsReport = {
  id: string; reference: string; generatedAt: Date; periodStart: Date; periodEnd: Date;
  content: OpsReportContent; evidence: OpsEvidence;
};

/** A report the current user generated, or a 404 (the same answer whether it exists or not). */
export async function getOwnOpsReport(user: CurrentUser, id: string): Promise<StoredOpsReport> {
  if (user.role !== "OPERATIONS_MANAGER") throw new AccessError(404, "Report not found.");
  const r = await db.opsReport.findUnique({ where: { id } });
  const content = r ? asOpsReportContent(r.content) : null;
  const evidence = r ? asOpsEvidence(r.evidence) : null;
  if (!r || r.ownerId !== user.id || !content || !evidence) throw new AccessError(404, "Report not found.");
  return { id: r.id, reference: r.reference, generatedAt: r.generatedAt, periodStart: r.periodStart, periodEnd: r.periodEnd, content, evidence };
}

export async function listOwnOpsReports(userId: string, take = 20, skip = 0) {
  const [rows, total] = await Promise.all([
    db.opsReport.findMany({
      where: { ownerId: userId }, orderBy: { generatedAt: "desc" }, take, skip,
      select: { id: true, reference: true, generatedAt: true, periodStart: true, periodEnd: true, allAssigned: true, projectIds: true, content: true },
    }),
    db.opsReport.count({ where: { ownerId: userId } }),
  ]);
  return {
    total,
    rows: rows.map((r) => {
      const c = asOpsReportContent(r.content);
      return { id: r.id, reference: r.reference, generatedAt: r.generatedAt, periodStart: r.periodStart, periodEnd: r.periodEnd, allAssigned: r.allAssigned,
        projects: c?.projects.map((p) => p.name) ?? [], percent: c?.overview.percent ?? null };
    }),
  };
}

/** Safe file names: the reference only (no project or person names in the file name). */
export const evidenceFileName = (reference: string) => `${reference}-source-evidence.xlsx`;
export const packageFileName = (reference: string) => `${reference}-report-package.zip`;
