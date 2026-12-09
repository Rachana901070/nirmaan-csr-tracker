// Projects page list (Task 18c): search, filters, sort and pages, all done in the database query,
// so the page stays fast as projects grow. Reads the URL's search params; no database change.
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { ProjectState } from "@/generated/prisma/enums";
import { PAGE_SIZE, type ProjectListParams, type Sort } from "./projects-list-params";
export * from "./projects-list-params";

export function projectWhere(p: ProjectListParams): Prisma.ProjectWhereInput {
  const and: Prisma.ProjectWhereInput[] = [];
  if (p.q) {
    const has = { contains: p.q, mode: "insensitive" as const };
    // Name, place, program or vertical (the old free-text programme is hidden, D2, so it isn't searched).
    and.push({ OR: [{ name: has }, { location: has }, { program: { name: has } }, { program: { vertical: { name: has } } }] });
  }
  // Hierarchy filters (slugs). A program slug is unique within its vertical; with no vertical it may match several.
  if (p.program) and.push({ program: { slug: p.program, ...(p.vertical ? { vertical: { slug: p.vertical } } : {}) } });
  else if (p.vertical) and.push({ program: { vertical: { slug: p.vertical } } });
  if (p.state === "current") and.push({ state: { not: "ARCHIVED" } });
  else if (p.state !== "all") and.push({ state: p.state as ProjectState });
  if (p.donor === "none") and.push({ donors: { none: {} } });
  else if (p.donor) and.push({ donors: { some: { donorId: p.donor } } });
  if (p.ops) and.push({ operationsManagerId: p.ops });
  return and.length ? { AND: and } : {};
}

const ORDER: Record<Sort, Prisma.ProjectOrderByWithRelationInput[]> = {
  newest: [{ createdAt: "desc" }, { id: "asc" }],
  name: [{ name: "asc" }, { id: "asc" }],
  end: [{ endDate: "asc" }, { name: "asc" }],
};

/** pageSize is only overridden by the check script, to test paging with a small set. */
export async function listProjects(p: ProjectListParams, pageSize: number = PAGE_SIZE) {
  const where = projectWhere(p);
  const [total, byState] = await Promise.all([
    db.project.count({ where }),
    db.project.groupBy({ by: ["state"], _count: { _all: true } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(p.page, pages); // e.g. after deleting the last project on the last page
  const projects = await db.project.findMany({
    where,
    orderBy: ORDER[p.sort],
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      operationsManager: { select: { name: true } },
      program: { select: { name: true, slug: true, vertical: { select: { name: true, slug: true } } } },
      donors: { include: { donor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
      // Newest update per milestone, to count completed milestones for the progress bar (19a.2).
      milestones: {
        select: {
          _count: { select: { progressUpdates: true } },
          progressUpdates: { orderBy: { recordedAt: "desc" }, take: 1, select: { status: true } },
        },
      },
    },
  });
  const count = (s: ProjectState) => byState.find((b) => b.state === s)?._count._all ?? 0;
  const summary = {
    total: byState.reduce((n, b) => n + b._count._all, 0),
    active: count("ACTIVE"),
    onHold: count("ON_HOLD"),
    completed: count("COMPLETED"),
    archived: count("ARCHIVED"),
  };
  const rows = projects.map((pr) => ({
    ...pr,
    milestoneCount: pr.milestones.length,
    updateCount: pr.milestones.reduce((n, m) => n + m._count.progressUpdates, 0),
    // Same rule as the status view: a milestone is completed when its newest update says Completed.
    completedCount: pr.milestones.filter((m) => m.progressUpdates[0]?.status === "COMPLETED").length,
    // Milestones whose newest update is At risk or Delayed: turns the progress line amber (19a.2).
    atRiskCount: pr.milestones.filter((m) => m.progressUpdates[0]?.status === "AT_RISK" || m.progressUpdates[0]?.status === "DELAYED").length,
  }));
  return { rows, total, page, pages, summary };
}

export type ProjectListRow = Awaited<ReturnType<typeof listProjects>>["rows"][number];
