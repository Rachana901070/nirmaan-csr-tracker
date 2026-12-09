// Setup data (plan T13, A14 split ownership): Partnerships creates projects and links donors;
// the assigned Operations Manager adds and edits milestones. Each change writes an audit row
// in the same transaction (T12, TC15).
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/access";
import { AccessError } from "@/lib/errors";
import { writeAudit, diff } from "@/lib/audit";
import { alertMilestoneChanged } from "@/lib/alerts";
import { requireValidProgram } from "@/lib/hierarchy/hierarchy";
import { Prisma } from "@/generated/prisma/client";
import {
  milestoneDateWarning,
  toDbDate,
  ValidationError,
  type MilestoneCreateInput,
  type MilestoneUpdateInput,
  type ProjectCreateInput,
  type ProjectDonorInput,
} from "@/lib/validation";

export async function createProject(user: CurrentUser, input: ProjectCreateInput) {
  const ops = await db.user.findUnique({ where: { id: input.operationsManagerId }, select: { role: true } });
  if (!ops || ops.role !== "OPERATIONS_MANAGER") {
    throw new ValidationError({ operationsManagerId: ["Choose an Operations Manager from the list."] });
  }
  const program = await requireValidProgram(input.programId, { verticalId: input.verticalId });
  return db.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        name: input.name,
        programId: program.id,
        programme: program.name, // legacy column (D2): hidden, kept equal to the program name for new projects
        location: input.location,
        startDate: toDbDate(input.startDate),
        endDate: toDbDate(input.endDate),
        state: input.state,
        operationsManagerId: input.operationsManagerId,
      },
    });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "Project",
      entityId: project.id,
      action: "create",
      after: { name: project.name, program: `${program.vertical.name} › ${program.name}`, programId: program.id, operationsManagerId: project.operationsManagerId, startDate: input.startDate, endDate: input.endDate },
    });
    return project;
  });
}

export async function linkDonor(user: CurrentUser, projectId: string, input: ProjectDonorInput) {
  const [project, donor] = await Promise.all([
    db.project.findUnique({ where: { id: projectId }, select: { id: true } }),
    db.donor.findUnique({ where: { id: input.donorId }, select: { id: true, name: true } }),
  ]);
  if (!project) throw new AccessError(404, "Project not found.");
  if (!donor) throw new ValidationError({ donorId: ["Choose a donor from the list."] });
  try {
    return await db.$transaction(async (tx) => {
      const link = await tx.projectDonor.create({
        data: {
          projectId,
          donorId: input.donorId,
          reportingFrequency: input.reportingFrequency,
          nextUpdateDue: input.nextUpdateDue ? toDbDate(input.nextUpdateDue) : null,
        },
      });
      await writeAudit(tx, {
        actorId: user.id,
        entityType: "ProjectDonor",
        entityId: link.id,
        action: "create",
        after: { projectId, donorId: input.donorId, reportingFrequency: input.reportingFrequency, nextUpdateDue: input.nextUpdateDue ?? null },
      });
      return link;
    });
  } catch (error) {
    // Step 4: one link per project and donor pair (unique index).
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ValidationError({ donorId: [`${donor.name} is already linked to this project.`] });
    }
    throw error;
  }
}

export async function addMilestone(user: CurrentUser, projectId: string, input: MilestoneCreateInput) {
  const project = await db.project.findUniqueOrThrow({ where: { id: projectId }, select: { startDate: true, endDate: true } });
  return db.$transaction(async (tx) => {
    const last = await tx.milestone.findFirst({ where: { projectId }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
    const milestone = await tx.milestone.create({
      data: {
        projectId,
        title: input.title,
        plannedDueDate: toDbDate(input.plannedDueDate),
        sortOrder: input.sortOrder ?? (last?.sortOrder ?? 0) + 1,
        plannedActivities: input.plannedActivities ?? [],
      },
    });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "Milestone",
      entityId: milestone.id,
      action: "create",
      after: { projectId, title: input.title, plannedDueDate: input.plannedDueDate, plannedActivities: input.plannedActivities ?? [] },
    });
    await alertMilestoneChanged(tx, { milestoneId: milestone.id, projectId, title: input.title, change: "added" });
    return { milestone, warning: milestoneDateWarning(input.plannedDueDate, project) };
  });
}

export async function editMilestone(user: CurrentUser, milestoneId: string, input: MilestoneUpdateInput) {
  return db.$transaction(async (tx) => {
    const current = await tx.milestone.findUniqueOrThrow({
      where: { id: milestoneId },
      include: { project: { select: { startDate: true, endDate: true } } },
    });
    const next = {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.plannedDueDate !== undefined ? { plannedDueDate: toDbDate(input.plannedDueDate) } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(input.plannedActivities !== undefined ? { plannedActivities: input.plannedActivities } : {}),
    };
    const changes = diff(current, next);
    if (!changes.changed) return { milestone: current, warning: null, changed: false };

    const milestone = await tx.milestone.update({ where: { id: milestoneId }, data: next });
    // E3: a changed due date is audited; overdue always uses the current date.
    await writeAudit(tx, { actorId: user.id, entityType: "Milestone", entityId: milestoneId, action: "update", before: changes.before, after: changes.after });
    await alertMilestoneChanged(tx, { milestoneId, projectId: current.projectId, title: milestone.title, change: "changed" });
    const warning = input.plannedDueDate ? milestoneDateWarning(input.plannedDueDate, current.project) : null;
    return { milestone, warning, changed: true };
  });
}
