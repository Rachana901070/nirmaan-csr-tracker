// Donor update review workflow (plan T11, D6 mandatory review, A2 export then mark as sent).
//   DRAFT --approve--> APPROVED --mark sent--> SENT
//   editing an APPROVED update returns it to DRAFT (TC11); a SENT update is never changed (E12).
// Every change: checks the version the screen showed (TC14), bumps it, and writes an audit row in the
// same transaction (T12, TC15).
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/access";
import { AccessError, ConflictError } from "@/lib/errors";
import type { DonorUpdate, DonorUpdateStatus, Prisma } from "@/generated/prisma/client";
import type { DonorUpdateEditInput, MarkSentInput } from "@/lib/validation";
import { formatDateTime } from "@/lib/freshness";
import { draftFromRecord } from "./generate";

type Tx = Prisma.TransactionClient;

async function load(tx: Tx, id: string): Promise<DonorUpdate> {
  const du = await tx.donorUpdate.findUnique({ where: { id } });
  if (!du) throw new AccessError(404, "Donor update not found.");
  return du;
}

function checkVersion(du: DonorUpdate, version: number) {
  if (du.version !== version) {
    throw new ConflictError("This donor update was changed somewhere else (another tab or person). Reload to see the latest.");
  }
}

/** Writes the change only if nobody else changed it in between (compare-and-set on version). */
async function save(tx: Tx, du: DonorUpdate, data: Prisma.DonorUpdateUncheckedUpdateManyInput) {
  const res = await tx.donorUpdate.updateMany({ where: { id: du.id, version: du.version }, data: { ...data, version: { increment: 1 } } });
  if (res.count === 0) throw new ConflictError("This donor update was just changed somewhere else. Reload to see the latest.");
  return tx.donorUpdate.findUniqueOrThrow({ where: { id: du.id } });
}

async function audit(tx: Tx, user: CurrentUser, id: string, action: string, before: object, after: object) {
  await tx.auditLog.create({
    data: { actorId: user.id, entityType: "DonorUpdate", entityId: id, action, before, after },
  });
}

const statusOf = (s: DonorUpdateStatus) => ({ status: s });

export async function editDonorUpdate(user: CurrentUser, id: string, input: DonorUpdateEditInput) {
  return db.$transaction(async (tx) => {
    const du = await load(tx, id);
    if (du.status === "SENT") {
      throw new ConflictError("This update was already sent and can't be changed. Create a new donor update for any correction.");
    }
    checkVersion(du, input.version);
    const backToDraft = du.status === "APPROVED";
    const updated = await save(tx, du, {
      title: input.title,
      body: input.body,
      ...(backToDraft ? { status: "DRAFT", approvedById: null, approvedAt: null } : {}),
    });
    await audit(tx, user, id, backToDraft ? "edit_returned_to_draft" : "edit", statusOf(du.status), statusOf(updated.status));
    // TC22: Gemini's draft was used and now its wording has been changed.
    if (du.aiDrafted) {
      await tx.aiRun.updateMany({
        where: { donorUpdateId: id, feature: "DONOR_NARRATIVE", outcome: "KEPT" },
        data: { outcome: "EDITED", outcomeAt: new Date() },
      });
    }
    return { donorUpdate: updated, returnedToDraft: backToDraft };
  });
}

export async function approveDonorUpdate(user: CurrentUser, id: string, version: number) {
  return db.$transaction(async (tx) => {
    const du = await load(tx, id);
    checkVersion(du, version);
    if (du.status !== "DRAFT" && du.status !== "REVIEWED") {
      throw new ConflictError(`This update is already ${du.status.toLowerCase()}.`);
    }
    const now = new Date();
    const updated = await save(tx, du, { status: "APPROVED", approvedById: user.id, approvedAt: now, reviewedAt: du.reviewedAt ?? now });
    await audit(tx, user, id, "approve", statusOf(du.status), statusOf("APPROVED"));
    return { donorUpdate: updated };
  });
}

export async function markDonorUpdateSent(user: CurrentUser, id: string, input: MarkSentInput) {
  return db.$transaction(async (tx) => {
    const du = await load(tx, id);
    // TC12: second attempt is blocked and the first sent date is kept (checked before the version on purpose).
    if (du.status === "SENT") {
      throw new ConflictError(`Already marked as sent on ${formatDateTime(du.sentAt!)} to ${du.sentTo}.`);
    }
    checkVersion(du, input.version);
    if (du.status !== "APPROVED") throw new ConflictError("Approve the update before marking it as sent.");
    const updated = await save(tx, du, { status: "SENT", sentAt: new Date(), sentTo: input.sentTo });
    await audit(tx, user, id, "mark_sent", statusOf("APPROVED"), { status: "SENT", sentTo: input.sentTo });
    return { donorUpdate: updated };
  });
}

/** TC13: rebuild a draft from the latest record (new text, new sources). Not allowed once sent. */
export async function regenerateDonorUpdate(user: CurrentUser, id: string, version: number) {
  const current = await db.donorUpdate.findUnique({ where: { id } });
  if (!current) throw new AccessError(404, "Donor update not found.");
  const draft = await draftFromRecord(current.donorId, current.periodStart, current.periodEnd);

  return db.$transaction(async (tx) => {
    const du = await load(tx, id);
    if (du.status === "SENT") throw new ConflictError("This update was already sent. Create a new donor update instead.");
    checkVersion(du, version);
    await tx.donorUpdateSource.deleteMany({ where: { donorUpdateId: id } });
    await tx.donorUpdateSource.createMany({ data: draft.sourceIds.map((progressUpdateId) => ({ donorUpdateId: id, progressUpdateId })) });
    const updated = await save(tx, du, {
      title: draft.title,
      body: draft.body,
      status: "DRAFT",
      aiDrafted: false,
      approvedById: null,
      approvedAt: null,
      generatedAt: new Date(),
    });
    await audit(tx, user, id, "regenerate", statusOf(du.status), { status: "DRAFT", sources: draft.sourceIds.length });
    return { donorUpdate: updated };
  });
}

/** AI1: put Gemini's checked draft in place of the current text. Still a Draft that needs approval (D6). */
export async function applyAiDraft(user: CurrentUser, id: string, input: { version: number; runId: string }) {
  return db.$transaction(async (tx) => {
    const du = await load(tx, id);
    if (du.status === "SENT") throw new ConflictError("This update was already sent and can't be changed.");
    checkVersion(du, input.version);
    const run = await tx.aiRun.findUnique({ where: { id: input.runId } });
    if (!run || run.donorUpdateId !== id || run.feature !== "DONOR_NARRATIVE") throw new AccessError(404, "Gemini draft not found.");
    if (run.status !== "SUCCESS") throw new ConflictError("This Gemini draft failed its checks and can't be used.");
    if (run.outcome) throw new ConflictError("This Gemini draft was already used or discarded. Ask Gemini for a new one.");
    const output = run.output as { body: string; sourceIds: string[] };

    // The draft was written from the record as it was at run time: link exactly those entries.
    await tx.donorUpdateSource.deleteMany({ where: { donorUpdateId: id } });
    await tx.donorUpdateSource.createMany({ data: output.sourceIds.map((progressUpdateId) => ({ donorUpdateId: id, progressUpdateId })) });
    const updated = await save(tx, du, {
      body: output.body,
      aiDrafted: true,
      status: "DRAFT",
      approvedById: null,
      approvedAt: null,
      generatedAt: run.createdAt,
    });
    // Any earlier Gemini draft that was in use is now replaced.
    await tx.aiRun.updateMany({
      where: { donorUpdateId: id, feature: "DONOR_NARRATIVE", outcome: "KEPT" },
      data: { outcome: "DISCARDED", outcomeAt: new Date() },
    });
    await tx.aiRun.update({ where: { id: run.id }, data: { outcome: "KEPT", outcomeAt: new Date() } });
    await audit(tx, user, id, "ai_draft_used", statusOf(du.status), { status: "DRAFT", aiRunId: run.id, sources: output.sourceIds.length });
    return { donorUpdate: updated, returnedToDraft: du.status === "APPROVED" };
  });
}

/** AI1: the person closed Gemini's draft without using it (TC22). */
export async function discardAiDraft(id: string, runId: string) {
  const res = await db.aiRun.updateMany({
    where: { id: runId, donorUpdateId: id, feature: "DONOR_NARRATIVE", outcome: null },
    data: { outcome: "DISCARDED", outcomeAt: new Date() },
  });
  return { discarded: res.count === 1 };
}

/** TC13: progress updates on this donor's active projects recorded after the draft was built. */
export async function newerUpdatesSince(du: Pick<DonorUpdate, "donorId" | "generatedAt">): Promise<number> {
  return db.progressUpdate.count({
    where: {
      recordedAt: { gt: du.generatedAt },
      milestone: { project: { state: "ACTIVE", donors: { some: { donorId: du.donorId } } } },
    },
  });
}
