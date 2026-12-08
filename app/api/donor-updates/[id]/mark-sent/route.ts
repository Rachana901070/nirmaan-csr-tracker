// POST /api/donor-updates/:id/mark-sent { version, sentTo }: record that Partnerships sent it (A2). Once only (TC12).
import { apiError, requireUser } from "@/lib/access";
import { markSentSchema, parseJson } from "@/lib/validation";
import { markDonorUpdateSent } from "@/lib/donor-update/workflow";

export async function POST(request: Request, ctx: RouteContext<"/api/donor-updates/[id]/mark-sent">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    const input = await parseJson(request, markSentSchema);
    return Response.json({ ok: true, ...(await markDonorUpdateSent(user, id, input)) });
  } catch (error) {
    return apiError(error);
  }
}
