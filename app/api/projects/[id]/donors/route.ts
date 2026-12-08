// POST /api/projects/:id/donors: Partnerships links a donor to a project, with its reporting rhythm (A4, A14).
import { apiError, requireUser } from "@/lib/access";
import { parseJson, projectDonorSchema } from "@/lib/validation";
import { linkDonor } from "@/lib/setup/setup";

export async function POST(request: Request, ctx: RouteContext<"/api/projects/[id]/donors">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    const input = await parseJson(request, projectDonorSchema);
    return Response.json({ ok: true, link: await linkDonor(user, id, input) }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
