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
    and.push({ OR: (["name", "programme", "location"] as const).map((f) => ({ [f]: { contains: p.q, mode: "insensitive" } })) });
  }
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

export async function listProjects(p: ProjectListParams) {
  const where = projectWhere(p);
  const [total, byState] = await Promise.all([
    db.project.count({ where }),
    db.project.groupBy({ by: ["state"], _count: { _all: true } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(p.page, pages); // e.g. after deleting the last project on the last page
  const projects = await db.project.findMany({
    where,
    orderBy: ORDER[p.sort],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: {
      operationsManager: { select: { name: true } },
      donors: { include: { donor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
      milestones: { select: { _count: { select: { progressUpdates: true } } } },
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
  }));
  return { rows, total, page, pages, summary };
}

export type ProjectListRow = Awaited<ReturnType<typeof listProjects>>["rows"][number];
