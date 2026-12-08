// POST /api/donor-updates/:id/regenerate { version }: rebuild the draft from the latest record (TC13, E6).
import { apiError, requireUser } from "@/lib/access";
import { parseJson, versionSchema } from "@/lib/validation";
import { regenerateDonorUpdate } from "@/lib/donor-update/workflow";

export async function POST(request: Request, ctx: RouteContext<"/api/donor-updates/[id]/regenerate">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    const { version } = await parseJson(request, versionSchema);
    return Response.json({ ok: true, ...(await regenerateDonorUpdate(user, id, version)) });
  } catch (error) {
    return apiError(error);
  }
}
