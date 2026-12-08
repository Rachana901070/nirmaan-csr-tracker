// POST /api/donor-updates/:id/ai-draft/discard { runId }: record that Gemini's draft was not used (TC22).
import { apiError, requireUser } from "@/lib/access";
import { aiDraftDiscardSchema, parseJson } from "@/lib/validation";
import { discardAiDraft } from "@/lib/donor-update/workflow";

export async function POST(request: Request, ctx: RouteContext<"/api/donor-updates/[id]/ai-draft/discard">) {
  try {
    await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    const { runId } = await parseJson(request, aiDraftDiscardSchema);
    return Response.json({ ok: true, ...(await discardAiDraft(id, runId)) });
  } catch (error) {
    return apiError(error);
  }
}
