// Evidence rules (Task 19e, E1, P5; viewing per decision 19e-1, agreed):
//   Add      the project's assigned Operations Manager, on an update of that project, project not archived, max 3 per update
//   View     that Operations Manager, Partnerships and Leadership (internal only; never sent to donors for now)
//   Delete   that Operations Manager or Partnerships (e.g. consent withdrawn); the file is removed and the delete audited
import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { AccessError, ConflictError, requireProgressRecorder, type CurrentUser } from "@/lib/access";
import { ValidationError } from "@/lib/validation";
import { writeAudit } from "@/lib/audit";
import { cleanImage } from "@/lib/evidence/process";
import { deleteFiles, saveFile } from "@/lib/evidence/storage";

export const MAX_PER_UPDATE = 3;

export const captionSchema = z
  .string()
  .trim()
  .min(3, "Add a short caption, e.g. \"New toilet block, school 2\".")
  .max(200, "Keep the caption under 200 characters.")
  .refine((c) => !/@|\d{10}/.test(c.replace(/[\s-]/g, "")), "Captions can't include email addresses or phone numbers.");

export const consentSchema = z.literal(true, { error: "Tick the consent box before uploading." });

export function canViewEvidence(user: CurrentUser, projectOpsManagerId: string): boolean {
  if (user.role === "OPERATIONS_MANAGER") return user.id === projectOpsManagerId;
  return user.role === "PARTNERSHIPS" || user.role === "VIEWER";
}

export async function addEvidence(
  user: CurrentUser,
  progressUpdateId: string,
  input: { file: Uint8Array; caption: unknown; consent: unknown },
) {
  const update = await db.progressUpdate.findUnique({
    where: { id: progressUpdateId },
    select: { id: true, milestone: { select: { id: true, projectId: true } }, _count: { select: { evidence: true } } },
  });
  if (!update) throw new AccessError(404, "Update not found.");
  await requireProgressRecorder(user, update.milestone.projectId);

  const caption = captionSchema.safeParse(input.caption);
  const consent = consentSchema.safeParse(input.consent);
  const fieldErrors: Record<string, string[]> = {};
  if (!caption.success) fieldErrors.caption = caption.error.issues.map((i) => i.message);
  if (!consent.success) fieldErrors.consent = ["Tick the consent box before uploading."];
  if (Object.keys(fieldErrors).length) throw new ValidationError(fieldErrors);
  if (update._count.evidence >= MAX_PER_UPDATE) throw new ConflictError(`An update can have at most ${MAX_PER_UPDATE} photos.`);

  const clean = await cleanImage(input.file); // throws EvidenceFileError with a plain message
  const id = randomUUID().replace(/-/g, "");
  const fullKey = `evidence/${id}/full.jpg`;
  const thumbKey = `evidence/${id}/thumb.jpg`;
  await saveFile(fullKey, clean.full, "image/jpeg");
  await saveFile(thumbKey, clean.thumb, "image/jpeg");

  try {
    return await db.$transaction(async (tx) => {
      const evidence = await tx.evidence.create({
        data: {
          progressUpdateId, fileUrl: fullKey, thumbKey, caption: caption.data!, contentType: "image/jpeg",
          sizeBytes: clean.full.byteLength, width: clean.width, height: clean.height, consentConfirmed: true, uploadedById: user.id,
        },
        select: { id: true, caption: true, width: true, height: true, uploadedAt: true },
      });
      await writeAudit(tx, {
        actorId: user.id, entityType: "Evidence", entityId: evidence.id, action: "upload",
        after: { progressUpdateId, milestoneId: update.milestone.id, caption: evidence.caption, consentConfirmed: true },
      });
      return evidence;
    });
  } catch (error) {
    await deleteFiles([fullKey, thumbKey]).catch(() => null); // don't leave orphan files behind
    throw error;
  }
}

/** The evidence row with what's needed to decide who may see it. */
export async function findEvidence(id: string) {
  return db.evidence.findUnique({
    where: { id },
    select: {
      id: true, fileUrl: true, thumbKey: true, caption: true,
      progressUpdate: { select: { milestone: { select: { id: true, project: { select: { id: true, operationsManagerId: true } } } } } },
    },
  });
}

export async function deleteEvidence(user: CurrentUser, id: string) {
  const ev = await findEvidence(id);
  if (!ev) throw new AccessError(404, "Photo not found.");
  const project = ev.progressUpdate.milestone.project;
  const allowed = user.role === "PARTNERSHIPS" || (user.role === "OPERATIONS_MANAGER" && user.id === project.operationsManagerId);
  if (!allowed) throw new AccessError(403, "Only the project's Operations Manager or Partnerships can remove a photo.");
  await db.$transaction(async (tx) => {
    await tx.evidence.delete({ where: { id } });
    await writeAudit(tx, {
      actorId: user.id, entityType: "Evidence", entityId: id, action: "delete",
      before: { milestoneId: ev.progressUpdate.milestone.id, caption: ev.caption },
    });
  });
  await deleteFiles([ev.fileUrl, ...(ev.thumbKey ? [ev.thumbKey] : [])]);
}
