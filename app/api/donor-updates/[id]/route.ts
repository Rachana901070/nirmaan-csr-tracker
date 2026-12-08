// PATCH /api/donor-updates/:id { title, body, version }: Partnerships edits the wording.
// Editing an approved update returns it to draft (TC11); a sent update can't change (E12).
import { apiError, requireUser } from "@/lib/access";
import { donorUpdateEditSchema, parseJson } from "@/lib/validation";
import { editDonorUpdate } from "@/lib/donor-update/workflow";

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
