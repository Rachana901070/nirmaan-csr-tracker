// PATCH  /api/projects/:id/donors/:donorId  Partnerships changes the reporting rhythm of a link.
// DELETE /api/projects/:id/donors/:donorId  Partnerships unlinks the donor, unless an unsent donor
// update for that donor includes this project (R3). Sent donor updates are never touched.
import { apiError, requireUser } from "@/lib/access";
import { parseJson, projectDonorUpdateSchema } from "@/lib/validation";
import { unlinkDonor, updateDonorLink } from "@/lib/setup/removal";

export async function PATCH(request: Request, ctx: RouteContext<"/api/projects/[id]/donors/[donorId]">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id, donorId } = await ctx.params;
    const input = await parseJson(request, projectDonorUpdateSchema);
    return Response.json({ ok: true, ...(await updateDonorLink(user, id, donorId, input)) });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/projects/[id]/donors/[donorId]">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id, donorId } = await ctx.params;
    return Response.json({ ok: true, unlinked: await unlinkDonor(user, id, donorId) });
  } catch (error) {
    return apiError(error);
  }
}
