// PATCH  /api/projects/:id  Partnerships edits details or state (Active, On hold, Completed, Archived). R1.
// DELETE /api/projects/:id  Partnerships deletes a project that has no progress updates. R1.
import { apiError, requireUser } from "@/lib/access";
import { parseJson, projectUpdateSchema } from "@/lib/validation";
import { deleteProject, updateProject } from "@/lib/setup/removal";

export async function PATCH(request: Request, ctx: RouteContext<"/api/projects/[id]">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    const input = await parseJson(request, projectUpdateSchema);
    return Response.json({ ok: true, ...(await updateProject(user, id, input)) });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/projects/[id]">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    return Response.json({ ok: true, deleted: await deleteProject(user, id) });
  } catch (error) {
    return apiError(error);
  }
}
