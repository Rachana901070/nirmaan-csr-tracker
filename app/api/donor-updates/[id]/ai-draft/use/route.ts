// POST /api/donor-updates/:id/ai-draft/use { version, runId }: replace the text with Gemini's checked draft.
import { apiError, requireUser } from "@/lib/access";
import { aiDraftUseSchema, parseJson } from "@/lib/validation";
import { applyAiDraft } from "@/lib/donor-update/workflow";

export async function POST(request: Request, ctx: RouteContext<"/api/donor-updates/[id]/ai-draft/use">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    const input = await parseJson(request, aiDraftUseSchema);
    return Response.json({ ok: true, ...(await applyAiDraft(user, id, input)) });
  } catch (error) {
    return apiError(error);
  }
}
