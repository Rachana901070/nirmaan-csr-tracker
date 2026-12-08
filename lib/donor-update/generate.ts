// Creates a donor update draft (plan T10): template text, source links and audit row in ONE transaction (T12).
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/access";
import { getMilestoneStatuses } from "@/lib/status";
import { toDbDate, ValidationError, type DonorUpdateCreateInput } from "@/lib/validation";
import { buildDonorUpdate, type DonorUpdateDraft } from "./template";

/** Builds the draft text for a donor and period from the current record (shared by create and regenerate). */
export async function draftFromRecord(
  donorId: string,
  periodStart: Date,
  periodEnd: Date,
): Promise<DonorUpdateDraft & { donorName: string }> {
  const donor = await db.donor.findUnique({ where: { id: donorId }, select: { id: true, name: true } });
  if (!donor) throw new ValidationError({ donorId: ["Donor not found."] });

  // E11, TC8: only this donor's linked, active projects.
  const rows = await getMilestoneStatuses({ donorId: donor.id });

  // E13, TC9: no linked projects (or no milestones yet) -> clear message, no draft.
  if (rows.length === 0) {
    throw new ValidationError({
      donorId: [`${donor.name} has no active projects with milestones yet. Link a project to this donor first.`],
    });
  }
  return { ...buildDonorUpdate({ donorName: donor.name, periodStart, periodEnd, rows }), donorName: donor.name };
}

export async function generateDonorUpdate(user: CurrentUser, input: DonorUpdateCreateInput) {
  const periodStart = toDbDate(input.periodStart);
  const periodEnd = toDbDate(input.periodEnd);
  const draft = await draftFromRecord(input.donorId, periodStart, periodEnd);
  const now = new Date();

  return db.$transaction(async (tx) => {
    const created = await tx.donorUpdate.create({
      data: {
        donorId: input.donorId,
        periodStart,
        periodEnd,
        title: draft.title,
        body: draft.body,
        status: "DRAFT",
        aiDrafted: false,
        generatedAt: now,
        createdById: user.id,
        sources: { create: draft.sourceIds.map((progressUpdateId) => ({ progressUpdateId })) },
      },
      select: { id: true, title: true },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        entityType: "DonorUpdate",
        entityId: created.id,
        action: "create",
        after: { status: "DRAFT", donorId: input.donorId, periodStart: input.periodStart, periodEnd: input.periodEnd, sources: draft.sourceIds.length },
      },
    });
    return { ...created, sourceCount: draft.sourceIds.length };
  });
}
