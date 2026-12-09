// POST /api/projects/:id/milestones: Partnerships add a milestone with optional planned activities
// (decisions A14 change, ms-1). Operations Managers get 403: they record progress, they don't define milestones.
import { apiError, requireMilestoneManager, requireUser } from "@/lib/access";
import { milestoneCreateSchema, parseJson } from "@/lib/validation";
import { addMilestone } from "@/lib/setup/setup";

export async function POST(request: Request, ctx: RouteContext<"/api/projects/[id]/milestones">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    await requireMilestoneManager(user, id);
    const input = await parseJson(request, milestoneCreateSchema);
    return Response.json({ ok: true, ...(await addMilestone(user, id, input)) }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
