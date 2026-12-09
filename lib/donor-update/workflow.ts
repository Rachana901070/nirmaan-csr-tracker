// Donor update review workflow (plan T11, D6 mandatory review, A2 export then mark as sent).
//   DRAFT --approve--> APPROVED --mark sent--> SENT
//   editing an APPROVED update returns it to DRAFT (TC11); a SENT update is never changed (E12).
// Every change: checks the version the screen showed (TC14), bumps it, and writes an audit row in the
// same transaction (T12, TC15).
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/access";
import { AccessError, ConflictError } from "@/lib/errors";
import type { DonorUpdate, DonorUpdateStatus, Prisma } from "@/generated/prisma/client";
import { ValidationError, type DonorReportEditInput, type DonorUpdateEditInput, type MarkSentInput } from "@/lib/validation";
import { formatDateTime } from "@/lib/freshness";
import { draftReport, linkedActiveProjects, photoOptions } from "./scope";
import { reportPlainText } from "./report";
import { asReportContent, type ReportContent } from "./report-types";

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
    // A visual report's figures come from the record (R7): its wording is edited with editDonorReport, never as raw text.
    if (asReportContent(du.content)) throw new ConflictError("This report's wording is edited section by section. Reload the page and try again.");
    const backToDraft = du.status === "APPROVED";
    const updated = await save(tx, du, {
      title: input.title,
      body: input.body,
      ...(backToDraft ? { status: "DRAFT", approvedById: null, approvedAt: null } : {}),
    });
    await audit(tx, user, id, backToDraft ? "edit_returned_to_draft" : "edit", statusOf(du.status), statusOf(updated.status));
    // TC22: AI's draft was used and now its wording has been changed.
    if (du.aiDrafted) {
      await tx.aiRun.updateMany({
        where: { donorUpdateId: id, feature: "DONOR_NARRATIVE", outcome: "KEPT" },
        data: { outcome: "EDITED", outcomeAt: new Date() },
      });
    }
    return { donorUpdate: updated, returnedToDraft: backToDraft };
  });
}

/**
 * Edit wording on a visual report (R7): the title, the introduction, each project's narrative and the chosen photos (R2).
 * Figures, statuses, tables and dates are copied from the stored snapshot unchanged. Photos must be consent-confirmed
 * photos of that project recorded by the period end; anything else is refused.
 */
export async function editDonorReport(user: CurrentUser, id: string, input: DonorReportEditInput) {
  const current = await db.donorUpdate.findUnique({ where: { id } });
  if (!current) throw new AccessError(404, "Donor update not found.");
  const content = asReportContent(current.content);
  if (!content) throw new ConflictError("This older update is edited as text. Reload the page and try again.");
  const options = await photoOptions(content, current.periodEnd, current.generatedAt);

  const sectionIds = new Set(content.projects.map((p) => p.id));
  const unknown = [...Object.keys(input.narratives), ...Object.keys(input.photos)].filter((pid) => !sectionIds.has(pid));
  if (unknown.length) throw new ValidationError({}, ["The edit names a project that isn't in this report. Reload the page and try again."]);
  const next: ReportContent = structuredClone(content);
  next.intro = input.intro.trim();
  for (const section of next.projects) {
    if (input.narratives[section.id] !== undefined) section.narrative = input.narratives[section.id].trim();
    if (input.photos[section.id] !== undefined) {
      const allowed = new Map((options.get(section.id) ?? []).map((ph) => [ph.id, ph]));
      const chosen = [...new Set(input.photos[section.id])];
      if (chosen.some((pid) => !allowed.has(pid))) {
        throw new ValidationError({ photos: [`A chosen photo can't be used for ${section.name}: only consent-confirmed photos of this project can be shared.`] });
      }
      section.photos = chosen.map((pid) => allowed.get(pid)!);
    }
  }

  return db.$transaction(async (tx) => {
    const du = await load(tx, id);
    if (du.status === "SENT") throw new ConflictError("This update was already sent and can't be changed. Create a new donor update for any correction.");
    checkVersion(du, input.version);
    const backToDraft = du.status === "APPROVED";
    const updated = await save(tx, du, {
      title: input.title,
      content: next,
      body: reportPlainText(next),
      ...(backToDraft ? { status: "DRAFT", approvedById: null, approvedAt: null } : {}),
    });
    const photoCount = next.projects.reduce((n, p) => n + p.photos.length, 0);
    await audit(tx, user, id, backToDraft ? "edit_returned_to_draft" : "edit", statusOf(du.status), { ...statusOf(updated.status), photos: photoCount });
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

/**
 * TC13: rebuild a draft from the latest record (new figures, new sources). Not allowed once sent.
 * R3: "All linked projects" follows the donor's current links; a report of chosen projects keeps its projects, minus any
 * that are no longer linked and active. The projects added or removed are returned and audited. Photos the person chose
 * are kept when still allowed; narratives go back to the factual wording (as the text did before).
 * Older text-only reports become visual reports covering all linked projects, which is what they covered.
 */
export async function regenerateDonorUpdate(user: CurrentUser, id: string, version: number) {
  const current = await db.donorUpdate.findUnique({ where: { id }, include: { projects: { select: { projectId: true } } } });
  if (!current) throw new AccessError(404, "Donor update not found.");
  const before = current.projects.map((p) => p.projectId);
  const oldContent = asReportContent(current.content);
  let scope: { allLinked: true } | { allLinked: false; projectIds: string[] } = { allLinked: true };
  if (!current.allLinked) {
    const linked = new Set((await linkedActiveProjects(current.donorId)).map((p) => p.id));
    const still = before.filter((pid) => linked.has(pid));
    if (still.length === 0) {
      throw new ConflictError("None of this report's projects is still linked to the donor as an active project. Create a new donor update instead.");
    }
    scope = { allLinked: false, projectIds: still };
  }
  const keepPhotos = oldContent ? new Map(oldContent.projects.map((p) => [p.id, p.photos.map((ph) => ph.id)])) : undefined;
  const draft = await draftReport(current.donorId, current.periodStart, current.periodEnd, scope, keepPhotos);
  const added = draft.projectIds.filter((pid) => !before.includes(pid));
  const removed = before.filter((pid) => !draft.projectIds.includes(pid));
  const names = new Map(draft.content.projects.map((p) => [p.id, p.name]));
  const removedNames = removed.length
    ? (await db.project.findMany({ where: { id: { in: removed } }, select: { id: true, name: true } })).map((p) => p.name)
    : [];

  return db.$transaction(async (tx) => {
    const du = await load(tx, id);
    if (du.status === "SENT") throw new ConflictError("This update was already sent. Create a new donor update instead.");
    checkVersion(du, version);
    await tx.donorUpdateSource.deleteMany({ where: { donorUpdateId: id } });
    await tx.donorUpdateSource.createMany({ data: draft.sourceIds.map((progressUpdateId) => ({ donorUpdateId: id, progressUpdateId })) });
    await tx.donorUpdateProject.deleteMany({ where: { donorUpdateId: id } });
    await tx.donorUpdateProject.createMany({ data: draft.projectIds.map((projectId) => ({ donorUpdateId: id, projectId })) });
    const updated = await save(tx, du, {
      title: draft.title,
      body: draft.body,
      content: draft.content,
      status: "DRAFT",
      aiDrafted: false,
      approvedById: null,
      approvedAt: null,
      generatedAt: new Date(),
    });
    // Older reports had no project rows: only report changes once there was a list to compare with.
    const changes = before.length ? { added: added.map((pid) => names.get(pid) ?? pid), removed: removedNames } : { added: [], removed: [] };
    await audit(tx, user, id, "regenerate", statusOf(du.status), { status: "DRAFT", sources: draft.sourceIds.length, ...changes });
    return { donorUpdate: updated, projectChanges: changes };
  });
}

/** AI1: put AI's checked draft in place of the current text. Still a Draft that needs approval (D6). */
export async function applyAiDraft(user: CurrentUser, id: string, input: { version: number; runId: string }) {
  return db.$transaction(async (tx) => {
    const du = await load(tx, id);
    if (du.status === "SENT") throw new ConflictError("This update was already sent and can't be changed.");
    checkVersion(du, input.version);
    const run = await tx.aiRun.findUnique({ where: { id: input.runId } });
    if (!run || run.donorUpdateId !== id || run.feature !== "DONOR_NARRATIVE") throw new AccessError(404, "AI draft not found.");
    if (run.status !== "SUCCESS") throw new ConflictError("This AI draft failed its checks and can't be used.");
    if (run.outcome) throw new ConflictError("This AI draft was already used or discarded. Ask AI for a new one.");
    const output = run.output as { body: string; sourceIds: string[]; intro?: string; narratives?: Record<string, string> };
    const content = asReportContent(du.content);
    // A visual report takes only the AI's wording (R8): figures, tables, sources and photos stay exactly as built.
    if (content) {
      if (!output.narratives || typeof output.intro !== "string") throw new ConflictError("This AI draft was made for the text version. Ask AI for a new one.");
      const next: ReportContent = structuredClone(content);
      next.intro = output.intro;
      for (const section of next.projects) if (output.narratives[section.id]) section.narrative = output.narratives[section.id];
      const updated = await save(tx, du, { content: next, body: reportPlainText(next), aiDrafted: true, status: "DRAFT", approvedById: null, approvedAt: null });
      await tx.aiRun.updateMany({
        where: { donorUpdateId: id, feature: "DONOR_NARRATIVE", outcome: "KEPT" },
        data: { outcome: "DISCARDED", outcomeAt: new Date() },
      });
      await tx.aiRun.update({ where: { id: run.id }, data: { outcome: "KEPT", outcomeAt: new Date() } });
      await audit(tx, user, id, "ai_draft_used", statusOf(du.status), { status: "DRAFT", aiRunId: run.id });
      return { donorUpdate: updated, returnedToDraft: du.status === "APPROVED" };
    }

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
    // Any earlier AI draft that was in use is now replaced.
    await tx.aiRun.updateMany({
      where: { donorUpdateId: id, feature: "DONOR_NARRATIVE", outcome: "KEPT" },
      data: { outcome: "DISCARDED", outcomeAt: new Date() },
    });
    await tx.aiRun.update({ where: { id: run.id }, data: { outcome: "KEPT", outcomeAt: new Date() } });
    await audit(tx, user, id, "ai_draft_used", statusOf(du.status), { status: "DRAFT", aiRunId: run.id, sources: output.sourceIds.length });
    return { donorUpdate: updated, returnedToDraft: du.status === "APPROVED" };
  });
}

/** AI1: the person closed AI's draft without using it (TC22). */
export async function discardAiDraft(id: string, runId: string) {
  const res = await db.aiRun.updateMany({
    where: { id: runId, donorUpdateId: id, feature: "DONOR_NARRATIVE", outcome: null },
    data: { outcome: "DISCARDED", outcomeAt: new Date() },
  });
  return { discarded: res.count === 1 };
}

/**
 * TC13: progress updates recorded after the draft was built, on the projects it covers (R1): the donor's active linked
 * projects for "All linked projects" and older reports, otherwise only the chosen projects.
 */
export async function newerUpdatesSince(du: Pick<DonorUpdate, "id" | "donorId" | "generatedAt" | "allLinked">): Promise<number> {
  const project = du.allLinked
    ? { state: "ACTIVE" as const, donors: { some: { donorId: du.donorId } } }
    : { donorUpdates: { some: { donorUpdateId: du.id } } };
  return db.progressUpdate.count({ where: { recordedAt: { gt: du.generatedAt }, milestone: { project } } });
}
