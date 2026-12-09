// POST /api/milestones/:id/updates: save a new progress update (plan T8, workflow W1).
// Rules: assigned Operations Manager only (Step 4, E10); Step 4 validation; server sets time and author;
// a repeated requestId returns the first save instead of a duplicate (E1, TC4); append-only (S1).
import { db } from "@/lib/db";
import { apiError, requireMilestoneRecorder, requireUser } from "@/lib/access";
import { parseJson, progressUpdateSchema, toDbDate, ValidationError } from "@/lib/validation";
import { Prisma } from "@/generated/prisma/client";
import { alertProgressUpdate } from "@/lib/alerts";
import { recordSuggestionOutcome } from "@/lib/ai/suggest-outcome";

export async function POST(request: Request, ctx: RouteContext<"/api/milestones/[id]/updates">) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER");
    const { id: milestoneId } = await ctx.params;
    await requireMilestoneRecorder(user, milestoneId);
    const input = await parseJson(request, progressUpdateSchema);

    // E1: same requestId already saved (double tap, or a retry after poor signal) -> return that entry.
    const existing = await db.progressUpdate.findUnique({ where: { requestId: input.requestId } });
    if (existing) {
      if (existing.milestoneId !== milestoneId) throw new ValidationError({}, ["This request ID was already used."]);
      return Response.json({ ok: true, duplicate: true, update: existing });
    }

    // E2: a correction must point to an earlier entry of the same milestone.
    if (input.correctsId) {
      const original = await db.progressUpdate.findUnique({ where: { id: input.correctsId }, select: { milestoneId: true } });
      if (!original || original.milestoneId !== milestoneId) {
        throw new ValidationError({ correctsId: ["The entry being corrected was not found for this milestone."] });
      }
    }

    try {
      const update = await db.progressUpdate.create({
        data: {
          milestoneId,
          requestId: input.requestId,
          status: input.status,
          note: input.note,
          activitiesDone: input.activitiesDone ?? null,
          expectedCompletionDate: input.expectedCompletionDate ? toDbDate(input.expectedCompletionDate) : null,
          correctsId: input.correctsId ?? null,
          correctionReason: input.correctsId ? (input.correctionReason ?? null) : null,
          recordedById: user.id, // the server decides who and when, never the browser
        },
      });
      await alertProgressUpdate(update.id); // T17: tell Partnerships; never fails the save
      // T18: this update started from an AI suggestion -> mark it, and log kept or edited (TC22).
      if (input.aiRunId && (await recordSuggestionOutcome(user.id, input.aiRunId, input).catch(() => false))) {
        await db.progressUpdate.update({ where: { id: update.id }, data: { aiAssisted: true } });
      }
      return Response.json({ ok: true, duplicate: false, update }, { status: 201 });
    } catch (error) {
      // Two identical requests arrived at the same moment: the unique index kept one; return it.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const first = await db.progressUpdate.findUnique({ where: { requestId: input.requestId } });
        if (first) return Response.json({ ok: true, duplicate: true, update: first });
      }
      throw error;
    }
  } catch (error) {
    return apiError(error);
  }
}
