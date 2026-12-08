// PATCH /api/donor-updates/:id { title, body, version }: Partnerships edits the wording.
// Editing an approved update returns it to draft (TC11); a sent update can't change (E12).
import { apiError, requireUser } from "@/lib/access";
import { donorUpdateEditSchema, parseJson } from "@/lib/validation";
import { editDonorUpdate } from "@/lib/donor-update/workflow";
import { discardDonorUpdate } from "@/lib/setup/removal";

export async function PATCH(request: Request, ctx: RouteContext<"/api/donor-updates/[id]">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    const input = await parseJson(request, donorUpdateEditSchema);
    return Response.json({ ok: true, ...(await editDonorUpdate(user, id, input)) });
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
