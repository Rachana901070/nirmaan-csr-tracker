// POST /api/milestones/:id/suggest/discard { runId }: the suggestion was cleared without saving (TC22).
import { apiError, requireUser } from "@/lib/access";
import { parseJson, suggestDiscardSchema } from "@/lib/validation";
import { discardSuggestion } from "@/lib/ai/suggest-outcome";

export async function POST(request: Request) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER");
    const { runId } = await parseJson(request, suggestDiscardSchema);
    return Response.json({ ok: true, discarded: await discardSuggestion(user.id, runId) });
  } catch (error) {
    return apiError(error);
  }
}
