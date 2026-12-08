// PATCH /api/milestones/:id: the assigned Operations Manager changes a milestone's title or due date.
// A due date outside the project dates is saved with a warning (Step 4). Changes are audited (E3).
import { apiError, requireMilestoneWriter, requireUser } from "@/lib/access";
import { milestoneUpdateSchema, parseJson } from "@/lib/validation";
import { editMilestone } from "@/lib/setup/setup";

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
