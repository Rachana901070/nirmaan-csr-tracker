// PATCH and DELETE /api/milestones/:id. PATCH: the assigned Operations Manager changes a milestone's title or due date.
// A due date outside the project dates is saved with a warning (Step 4). Changes are audited (E3).
import { apiError, requireMilestoneWriter, requireUser } from "@/lib/access";
import { milestoneUpdateSchema, parseJson } from "@/lib/validation";
import { editMilestone } from "@/lib/setup/setup";
import { deleteMilestone } from "@/lib/setup/removal";

export async function PATCH(request: Request, ctx: RouteContext<"/api/milestones/[id]">) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER");
    const { id } = await ctx.params;
    await requireMilestoneWriter(user, id);
    const input = await parseJson(request, milestoneUpdateSchema);
    return Response.json({ ok: true, ...(await editMilestone(user, id, input)) });
  } catch (error) {
    return apiError(error);
  }
}

// DELETE /api/milestones/:id: the assigned Ops Manager deletes a milestone that has no progress updates (R1).
export async function DELETE(_request: Request, ctx: RouteContext<"/api/milestones/[id]">) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER");
    const { id } = await ctx.params;
    await requireMilestoneWriter(user, id);
    return Response.json({ ok: true, deleted: await deleteMilestone(user, id) });
  } catch (error) {
    return apiError(error);
  }
}
