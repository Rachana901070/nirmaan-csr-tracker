// POST /api/milestones/:id/suggest { quickNote }: AI2 suggested form fields (plan T18).
// Assigned Operations Manager only, same check as saving an update. Saves nothing but the run log.
import { apiError, requireMilestoneRecorder, requireUser } from "@/lib/access";
import { parseJson, suggestRequestSchema } from "@/lib/validation";
import { runSuggestion } from "@/lib/ai/suggest";

export const maxDuration = 60; // the model call itself stops at 20 s (AI_TIMEOUT_MS)

export async function POST(request: Request, ctx: RouteContext<"/api/milestones/[id]/suggest">) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER");
    const { id } = await ctx.params;
    await requireMilestoneRecorder(user, id);
    const { quickNote } = await parseJson(request, suggestRequestSchema);
    return Response.json(await runSuggestion(user, id, quickNote));
  } catch (error) {
    return apiError(error);
  }
}
