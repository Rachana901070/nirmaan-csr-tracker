// POST /api/donor-updates/:id/approve { version }: only Partnerships approves (D6, Step 4).
import { apiError, requireUser } from "@/lib/access";
import { parseJson, versionSchema } from "@/lib/validation";
import { approveDonorUpdate } from "@/lib/donor-update/workflow";

export async function POST(request: Request, ctx: RouteContext<"/api/donor-updates/[id]/approve">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    const { version } = await parseJson(request, versionSchema);
    return Response.json({ ok: true, ...(await approveDonorUpdate(user, id, version)) });
  } catch (error) {
    return apiError(error);
  }
}
