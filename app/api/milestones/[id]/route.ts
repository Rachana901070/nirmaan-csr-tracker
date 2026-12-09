// PATCH and DELETE /api/milestones/:id (decisions A14 change, ms-1): Partnerships change a milestone's title, due date
// or planned activities, or delete it. A due date outside the project dates is saved with a warning (Step 4).
// Changes are audited (E3) and the project's Ops Manager gets an in-app alert (ms-5).
import { apiError, requireMilestoneManagerFor, requireUser } from "@/lib/access";
import { milestoneUpdateSchema, parseJson } from "@/lib/validation";
import { editMilestone } from "@/lib/setup/setup";
import { deleteMilestone } from "@/lib/setup/removal";

export async function PATCH(request: Request, ctx: RouteContext<"/api/milestones/[id]">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    await requireMilestoneManagerFor(user, id);
    const input = await parseJson(request, milestoneUpdateSchema);
    return Response.json({ ok: true, ...(await editMilestone(user, id, input)) });
  } catch (error) {
    return apiError(error);
  }
}

// DELETE /api/milestones/:id: Partnerships delete a milestone that has no progress updates (R1).
export async function DELETE(_request: Request, ctx: RouteContext<"/api/milestones/[id]">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    await requireMilestoneManagerFor(user, id);
    return Response.json({ ok: true, deleted: await deleteMilestone(user, id) });
  } catch (error) {
    return apiError(error);
  }
}
