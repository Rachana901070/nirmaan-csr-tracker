// POST /api/projects/:id/milestones: the project's assigned Operations Manager adds a milestone (A14).
import { apiError, requireProjectWriter, requireUser } from "@/lib/access";
import { milestoneCreateSchema, parseJson } from "@/lib/validation";
import { addMilestone } from "@/lib/setup/setup";

export async function POST(request: Request, ctx: RouteContext<"/api/projects/[id]/milestones">) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER");
    const { id } = await ctx.params;
    await requireProjectWriter(user, id);
    const input = await parseJson(request, milestoneCreateSchema);
    return Response.json({ ok: true, ...(await addMilestone(user, id, input)) }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
