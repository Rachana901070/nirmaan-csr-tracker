// Quick voice update (E3): the only projects and milestones a note can match. Loaded for the signed-in
// Operations Manager only, so nothing outside their assignment can ever be returned. Completed and archived
// projects are loaded too, only so the person is told why they can't be updated.
import { db } from "@/lib/db";
import { STATUS_LABELS } from "@/lib/validation/common";
import type { ProjectCandidate } from "./match";

export async function loadCandidates(userId: string): Promise<ProjectCandidate[]> {
  const projects = await db.project.findMany({
    where: { operationsManagerId: userId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      location: true,
      state: true,
      program: { select: { name: true } },
      milestones: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          title: true,
          plannedActivities: true,
          progressUpdates: { orderBy: { recordedAt: "desc" }, take: 1, select: { status: true } },
        },
      },
    },
  });
  return projects.map((p) => ({
    id: p.id,
    name: p.name,
    location: p.location,
    programName: p.program?.name ?? null,
    state: p.state,
    milestones: p.milestones.map((m) => {
      const last = m.progressUpdates[0]?.status ?? null;
      return { id: m.id, title: m.title, activities: m.plannedActivities, completed: last === "COMPLETED", lastStatus: last ? STATUS_LABELS[last] : null };
    }),
  }));
}
