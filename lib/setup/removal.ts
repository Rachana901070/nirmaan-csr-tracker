// Removing and changing setup records (R1 to R4, agreed 8 Dec 2026).
// One rule: a record can be deleted only while nothing depends on it. Once it has history it is
// archived (projects), unlinked (donor links) or corrected (progress updates, S1).
// Every check runs inside the same transaction as the change, and every removal writes an audit
// row holding a snapshot of what was removed (T12). Roles are checked by the API routes (A14).
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/access";
import { AccessError, ConflictError } from "@/lib/errors";
import { alertMilestoneChanged } from "@/lib/alerts";
import { writeAudit, diff } from "@/lib/audit";
import { requireValidProgram } from "@/lib/hierarchy/hierarchy";
import { Prisma } from "@/generated/prisma/client";
import { toDbDate, ValidationError, type DonorCreateInput, type ProjectDonorUpdateInput, type ProjectUpdateInput } from "@/lib/validation";

const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

/** What removing a project would take with it, for the confirmation panel and the server check. */
export async function projectDependents(projectId: string, tx: Prisma.TransactionClient = db) {
  const [milestones, donorLinks, progressUpdates] = await Promise.all([
    tx.milestone.count({ where: { projectId } }),
    tx.projectDonor.count({ where: { projectId } }),
    tx.progressUpdate.count({ where: { milestone: { projectId } } }),
  ]);
  return { milestones, donorLinks, progressUpdates };
}

// --- Projects (Partnerships) --------------------------------------------------------------

export async function updateProject(user: CurrentUser, projectId: string, input: ProjectUpdateInput) {
  if (input.operationsManagerId) {
    const ops = await db.user.findUnique({ where: { id: input.operationsManagerId }, select: { role: true } });
    if (!ops || ops.role !== "OPERATIONS_MANAGER") throw new ValidationError({ operationsManagerId: ["Choose an Operations Manager from the list."] });
  }
  return db.$transaction(async (tx) => {
    const current = await tx.project.findUnique({ where: { id: projectId } });
    if (!current) throw new AccessError(404, "Project not found.");
    // Hierarchy (D3): the program can change but never be cleared; an archived program is kept only if it is the current one.
    const program = input.programId !== undefined && input.programId !== current.programId
      ? await requireValidProgram(input.programId, { verticalId: input.verticalId, currentProgramId: current.programId })
      : null;
    const next = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(program ? { programId: program.id } : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.startDate !== undefined ? { startDate: toDbDate(input.startDate) } : {}),
      ...(input.endDate !== undefined ? { endDate: toDbDate(input.endDate) } : {}),
      ...(input.operationsManagerId !== undefined ? { operationsManagerId: input.operationsManagerId } : {}),
      ...(input.state !== undefined ? { state: input.state } : {}),
    };
    const start = next.startDate ?? current.startDate;
    const end = next.endDate ?? current.endDate;
    if (end < start) throw new ValidationError({ endDate: ["End date must be on or after the start date."] });
    if (next.name) {
      const clash = await tx.project.findFirst({ where: { id: { not: projectId }, name: { equals: next.name, mode: "insensitive" } }, select: { id: true } });
      if (clash) throw new ValidationError({ name: ["Another project already has this name."] });
    }
    const changes = diff(current, next);
    if (!changes.changed) return { project: current, changed: false };
    const project = await tx.project.update({ where: { id: projectId }, data: next });
    const action = input.state === "ARCHIVED" && current.state !== "ARCHIVED" ? "archive" : current.state === "ARCHIVED" && input.state && input.state !== "ARCHIVED" ? "restore" : "update";
    if (program) {
      // Readable names next to the ids, so project history shows "Education › Foundational Literacy".
      const old = await tx.program.findUnique({ where: { id: current.programId }, include: { vertical: true } });
      changes.before.program = old ? `${old.vertical.name} › ${old.name}` : "(none)";
      changes.after.program = `${program.vertical.name} › ${program.name}`;
    }
    await writeAudit(tx, { actorId: user.id, entityType: "Project", entityId: projectId, action, before: changes.before, after: changes.after });
    return { project, changed: true };
  });
}

/** R1: delete only while the project has no progress updates. Its empty milestones and donor links go with it. */
export async function deleteProject(user: CurrentUser, projectId: string) {
  return db.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: projectId },
      include: { milestones: { select: { id: true, title: true } }, donors: { select: { id: true, donorId: true, reportingFrequency: true } } },
    });
    if (!project) throw new AccessError(404, "Project not found.");
    const deps = await projectDependents(projectId, tx);
    if (deps.progressUpdates > 0) {
      throw new ConflictError(`"${project.name}" has ${deps.progressUpdates} progress update${deps.progressUpdates === 1 ? "" : "s"}, so it can't be deleted. Archive it instead; it can be restored later.`);
    }
    // A donor update that covered this project must keep saying so (R1), so the project is archived instead.
    const inReports = await tx.donorUpdateProject.count({ where: { projectId } });
    if (inReports > 0) {
      throw new ConflictError(`"${project.name}" is included in ${inReports} donor update${inReports === 1 ? "" : "s"}, so it can't be deleted. Archive it instead; it can be restored later.`);
    }
    const milestoneIds = project.milestones.map((m) => m.id);
    await tx.alert.deleteMany({ where: { entityId: { in: milestoneIds } } }); // alerts must not lead to a missing page
    await tx.project.delete({ where: { id: projectId } }); // cascades its (empty) milestones and donor links
    await writeAudit(tx, {
      actorId: user.id, entityType: "Project", entityId: projectId, action: "delete",
      before: {
        name: project.name, programme: project.programme, location: project.location,
        startDate: day(project.startDate), endDate: day(project.endDate), operationsManagerId: project.operationsManagerId,
        milestones: project.milestones.map((m) => m.title),
        donorLinks: project.donors.map((d) => ({ donorId: d.donorId, reportingFrequency: d.reportingFrequency })),
      },
    });
    return { name: project.name, ...deps };
  });
}

// --- Milestones (Partnerships, decision A14 change) ---------------------------------------------

/** R1: delete only while the milestone has no progress updates. */
export async function deleteMilestone(user: CurrentUser, milestoneId: string) {
  return db.$transaction(async (tx) => {
    const m = await tx.milestone.findUnique({ where: { id: milestoneId }, include: { _count: { select: { progressUpdates: true } } } });
    if (!m) throw new AccessError(404, "Milestone not found.");
    const n = m._count.progressUpdates;
    if (n > 0) {
      throw new ConflictError(`"${m.title}" has ${n} progress update${n === 1 ? "" : "s"}, so it can't be deleted. Edit its title, due date or planned activities instead.`);
    }
    await tx.alert.deleteMany({ where: { entityId: milestoneId } });
    await tx.milestone.delete({ where: { id: milestoneId } });
    await writeAudit(tx, {
      actorId: user.id, entityType: "Milestone", entityId: milestoneId, action: "delete",
      before: { projectId: m.projectId, title: m.title, plannedDueDate: day(m.plannedDueDate), sortOrder: m.sortOrder, plannedActivities: m.plannedActivities },
    });
    await alertMilestoneChanged(tx, { milestoneId, projectId: m.projectId, title: m.title, change: "deleted" });
    return { title: m.title, projectId: m.projectId };
  });
}

// --- Project-donor links (Partnerships) ----------------------------------------------------

/** Unsent donor updates for this donor that include progress from this project (R3 blocks unlinking). */
export async function openUpdatesUsingProject(projectId: string, donorId: string, tx: Prisma.TransactionClient = db) {
  return tx.donorUpdate.findMany({
    where: { donorId, status: { not: "SENT" }, sources: { some: { progressUpdate: { milestone: { projectId } } } } },
    select: { id: true, title: true, status: true },
  });
}

async function findLink(tx: Prisma.TransactionClient, projectId: string, donorId: string) {
  const link = await tx.projectDonor.findUnique({
    where: { projectId_donorId: { projectId, donorId } },
    include: { donor: { select: { name: true } }, project: { select: { name: true } } },
  });
  if (!link) throw new AccessError(404, "This donor is not linked to the project.");
  return link;
}

export async function updateDonorLink(user: CurrentUser, projectId: string, donorId: string, input: ProjectDonorUpdateInput) {
  return db.$transaction(async (tx) => {
    const link = await findLink(tx, projectId, donorId);
    const next = {
      reportingFrequency: input.reportingFrequency,
      ...(input.nextUpdateDue !== undefined ? { nextUpdateDue: input.nextUpdateDue ? toDbDate(input.nextUpdateDue) : null } : {}),
    };
    const changes = diff(link, next);
    if (!changes.changed) return { changed: false };
    await tx.projectDonor.update({ where: { id: link.id }, data: next });
    await writeAudit(tx, { actorId: user.id, entityType: "ProjectDonor", entityId: link.id, action: "update", before: changes.before, after: changes.after });
    return { changed: true };
  });
}

/** R3: unlink, unless an unsent donor update for this donor includes this project. Sent updates are untouched. */
export async function unlinkDonor(user: CurrentUser, projectId: string, donorId: string) {
  return db.$transaction(async (tx) => {
    const link = await findLink(tx, projectId, donorId);
    const open = await openUpdatesUsingProject(projectId, donorId, tx);
    if (open.length > 0) {
      const names = open.map((u) => `"${u.title}" (${u.status.toLowerCase()})`).join(", ");
      throw new ConflictError(`Can't unlink ${link.donor.name} yet: ${names} includes this project and hasn't been sent. Mark it sent, or discard it if it's still a draft, then unlink.`);
    }
    await tx.alert.deleteMany({ where: { type: "DONOR_UPDATE_DUE", entityId: donorId } }); // re-created on next page load if another link is still due
    await tx.projectDonor.delete({ where: { id: link.id } });
    await writeAudit(tx, {
      actorId: user.id, entityType: "ProjectDonor", entityId: link.id, action: "delete",
      before: { projectId, donorId, reportingFrequency: link.reportingFrequency, nextUpdateDue: day(link.nextUpdateDue) },
    });
    return { donorName: link.donor.name, projectName: link.project.name };
  });
}

// --- Donor updates (Partnerships) ----------------------------------------------------------

/** R4: Draft and Reviewed only. Permanent delete with an audit snapshot; AI run logs stay (set null). */
export async function discardDonorUpdate(user: CurrentUser, donorUpdateId: string) {
  return db.$transaction(async (tx) => {
    const du = await tx.donorUpdate.findUnique({ where: { id: donorUpdateId }, include: { sources: { select: { progressUpdateId: true } } } });
    if (!du) throw new AccessError(404, "Donor update not found.");
    if (du.status === "APPROVED" || du.status === "SENT") {
      throw new ConflictError(`This donor update is ${du.status.toLowerCase()}, so it is kept as a record and can't be discarded.`);
    }
    await tx.donorUpdate.delete({ where: { id: donorUpdateId } });
    await writeAudit(tx, {
      actorId: user.id, entityType: "DonorUpdate", entityId: donorUpdateId, action: "discard",
      before: {
        donorId: du.donorId, title: du.title, status: du.status, body: du.body, aiDrafted: du.aiDrafted,
        periodStart: day(du.periodStart), periodEnd: day(du.periodEnd), sources: du.sources.map((s) => s.progressUpdateId),
      },
    });
    return { title: du.title };
  });
}

// --- Donors (Partnerships, R2: create only) -------------------------------------------------

export async function createDonor(user: CurrentUser, input: DonorCreateInput) {
  return db.$transaction(async (tx) => {
    const clash = await tx.donor.findFirst({ where: { name: { equals: input.name, mode: "insensitive" } }, select: { id: true } });
    if (clash) throw new ValidationError({ name: ["A donor with this name already exists."] });
    const donor = await tx.donor.create({ data: input });
    // The contact email stays out of the audit row, like everywhere else outside Partnerships screens.
    await writeAudit(tx, { actorId: user.id, entityType: "Donor", entityId: donor.id, action: "create", after: { name: donor.name } });
    return donor;
  });
}
