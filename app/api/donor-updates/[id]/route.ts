// PATCH /api/donor-updates/:id: Partnerships edits the wording.
//   Visual report (R7): { version, title, intro, narratives: { projectId: text }, photos: { projectId: [evidenceId] } }
//   Older text report:  { version, title, body }
// Editing an approved update returns it to draft (TC11); a sent update can't change (E12).
import { apiError, requireUser } from "@/lib/access";
import { donorReportEditSchema, donorUpdateEditSchema, ValidationError, fieldErrorsOf } from "@/lib/validation";
import { editDonorReport, editDonorUpdate } from "@/lib/donor-update/workflow";
import { discardDonorUpdate } from "@/lib/setup/removal";

export async function PATCH(request: Request, ctx: RouteContext<"/api/donor-updates/[id]">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    const raw: unknown = await request.json().catch(() => {
      throw new ValidationError({}, ["The request body must be JSON."]);
    });
    const visual = typeof raw === "object" && raw !== null && "intro" in raw;
    const parsed = (visual ? donorReportEditSchema : donorUpdateEditSchema).safeParse(raw);
    if (!parsed.success) {
      const { fieldErrors, formErrors } = fieldErrorsOf(parsed.error);
      throw new ValidationError(fieldErrors, formErrors);
    }
    const result = visual
      ? await editDonorReport(user, id, parsed.data as Parameters<typeof editDonorReport>[2])
      : await editDonorUpdate(user, id, parsed.data as Parameters<typeof editDonorUpdate>[2]);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}

// DELETE /api/donor-updates/:id: Partnerships discards a Draft or Reviewed update (R4). Approved and sent are kept.
export async function DELETE(_request: Request, ctx: RouteContext<"/api/donor-updates/[id]">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    return Response.json({ ok: true, discarded: await discardDonorUpdate(user, id) });
  } catch (error) {
    return apiError(error);
  }
}
