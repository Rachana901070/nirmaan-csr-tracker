// Project scope for donor updates (Partnerships refinements, R1, R3) and loading the recorded data a report is built from.
// The server decides which projects a donor update may cover: only active projects linked to that donor. A project ID
// that isn't one of them is refused with a field error, never silently dropped, so a modified request can't widen a report.
import { db } from "@/lib/db";
import { ValidationError } from "@/lib/validation";
import { localDateKey, dbDateKey } from "@/lib/freshness";
import { buildReport, endOfLocalDay, photoCandidates, type BuildResult, type SourcePhoto, type SourceProject } from "./report";
import { MAX_PHOTOS_PER_PROJECT, type ReportContent, type ReportPhoto } from "./report-types";

export type ScopeInput = { allLinked: true } | { allLinked: false; projectIds: string[] };

export type LinkedProject = { id: string; name: string; vertical: string; program: string; location: string; milestones: number };

/** Active projects linked to a donor, for the project picker and for "All linked projects". */
export async function linkedActiveProjects(donorId: string): Promise<LinkedProject[]> {
  const rows = await db.project.findMany({
    where: { state: "ACTIVE", donors: { some: { donorId } } },
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, location: true,
      program: { select: { name: true, vertical: { select: { name: true } } } },
      _count: { select: { milestones: true } },
    },
  });
  return rows.map((p) => ({ id: p.id, name: p.name, vertical: p.program.vertical.name, program: p.program.name, location: p.location, milestones: p._count.milestones }));
}

/** The project IDs a report covers. Throws a field error for anything outside the donor's linked active projects. */
export async function resolveScope(donorId: string, donorName: string, scope: ScopeInput): Promise<string[]> {
  const linked = await linkedActiveProjects(donorId);
  const withMilestones = linked.filter((p) => p.milestones > 0);
  if (scope.allLinked) {
    if (withMilestones.length === 0) {
      throw new ValidationError({ donorId: [`${donorName} has no active projects with milestones yet. Link a project to this donor first.`] });
    }
    return withMilestones.map((p) => p.id);
  }
  const ids = [...new Set(scope.projectIds)];
  if (ids.length === 0) throw new ValidationError({ projectIds: ["Choose at least one project, or All linked projects."] });
  const allowed = new Map(linked.map((p) => [p.id, p]));
  const outside = ids.filter((id) => !allowed.has(id));
  if (outside.length) {
    throw new ValidationError({ projectIds: [`${outside.length === 1 ? "One chosen project isn't" : `${outside.length} chosen projects aren't`} linked to ${donorName} as an active project. Reload and choose again.`] });
  }
  const empty = ids.filter((id) => allowed.get(id)!.milestones === 0);
  if (empty.length === ids.length) throw new ValidationError({ projectIds: ["The chosen projects have no milestones yet, so there is nothing to report."] });
  return ids.filter((id) => !empty.includes(id)).sort((a, b) => allowed.get(a)!.name.localeCompare(allowed.get(b)!.name));
}

/** Everything a report needs about these projects, up to the moment `at`. Only these projects are read. */
export async function loadSources(projectIds: string[], at: Date): Promise<{ projects: SourceProject[]; photos: SourcePhoto[] }> {
  const rows = await db.project.findMany({
    where: { id: { in: projectIds } },
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, location: true, startDate: true, endDate: true,
      program: { select: { name: true, vertical: { select: { name: true } } } },
      milestones: {
        select: {
          id: true, title: true, sortOrder: true, plannedDueDate: true, plannedActivities: true, createdAt: true,
          progressUpdates: {
            where: { recordedAt: { lte: at } },
            select: {
              id: true, status: true, note: true, activitiesDone: true, expectedCompletionDate: true, recordedAt: true, correctsId: true,
              evidence: { select: { id: true, caption: true, width: true, height: true, consentConfirmed: true } },
            },
          },
        },
      },
    },
  });
  const photos: SourcePhoto[] = [];
  const projects: SourceProject[] = rows.map((p) => ({
    id: p.id, name: p.name, location: p.location, startDate: p.startDate, endDate: p.endDate,
    verticalName: p.program.vertical.name, programName: p.program.name,
    milestones: p.milestones.map((m) => {
      for (const u of m.progressUpdates) for (const e of u.evidence) photos.push({ ...e, recordedAt: u.recordedAt, projectId: p.id });
      return {
        id: m.id, title: m.title, sortOrder: m.sortOrder, plannedDueDate: m.plannedDueDate, plannedActivities: m.plannedActivities, createdAt: m.createdAt,
        updates: m.progressUpdates.map((u) => ({ id: u.id, status: u.status, note: u.note, activitiesDone: u.activitiesDone, expectedCompletionDate: u.expectedCompletionDate, recordedAt: u.recordedAt, correctsId: u.correctsId })),
      };
    }),
  }));
  return { projects, photos };
}

/** The moment statuses are taken at (R4): the end of the period end day, or now if the period hasn't ended. */
export function reportMoment(periodEnd: Date, now: Date = new Date()): Date {
  const endKey = dbDateKey(periodEnd);
  return endKey < localDateKey(now) ? endOfLocalDay(endKey) : now;
}

export type DraftReport = BuildResult & { projectIds: string[]; donorName: string };

/** Builds a report for a donor, period and scope from the current record. Shared by create and regenerate. */
export async function draftReport(
  donorId: string,
  periodStart: Date,
  periodEnd: Date,
  scope: ScopeInput,
  keepPhotos?: Map<string, string[]>,
): Promise<DraftReport> {
  const donor = await db.donor.findUnique({ where: { id: donorId }, select: { name: true } });
  if (!donor) throw new ValidationError({ donorId: ["Donor not found."] });
  const projectIds = await resolveScope(donorId, donor.name, scope);
  const now = new Date();
  const at = reportMoment(periodEnd, now);
  const { projects, photos } = await loadSources(projectIds, at);
  const built = buildReport({ donorName: donor.name, periodStart, periodEnd, allLinked: scope.allLinked, projects, now });
  // Regenerate keeps photos the person chose before, if they are still allowed (consent, project, date).
  if (keepPhotos) {
    for (const section of built.content.projects) {
      const allowed = new Map(photoCandidates(photos, section.id, at).map((p) => [p.id, p]));
      section.photos = (keepPhotos.get(section.id) ?? []).flatMap((id) => (allowed.has(id) ? [allowed.get(id)!] : [])).slice(0, MAX_PHOTOS_PER_PROJECT);
    }
  }
  return { ...built, projectIds, donorName: donor.name };
}

/** Photos Partnerships may choose from for each project of a stored report (R2). */
export async function photoOptions(content: ReportContent, periodEnd: Date, generatedAt: Date): Promise<Map<string, ReportPhoto[]>> {
  const at = reportMoment(periodEnd, generatedAt);
  const { photos } = await loadSources(content.projects.map((p) => p.id), at);
  return new Map(content.projects.map((p) => [p.id, photoCandidates(photos, p.id, at)]));
}
