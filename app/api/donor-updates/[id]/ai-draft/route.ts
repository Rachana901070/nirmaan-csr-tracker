// POST /api/donor-updates/:id/ai-draft { version }: ask Gemini for a narrative draft (AI1, plan T14).
// Partnerships only. Always answers 200 with a status; a failed or switched-off run never changes the update.
import { apiError, requireUser } from "@/lib/access";
import { parseJson, versionSchema } from "@/lib/validation";
import { runNarrative } from "@/lib/ai/narrative";

export const maxDuration = 60; // the model call itself stops at 20 s (AI_TIMEOUT_MS)

export async function POST(request: Request, ctx: RouteContext<"/api/donor-updates/[id]/ai-draft">) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    const { version } = await parseJson(request, versionSchema);
    return Response.json(await runNarrative(user, id, version));
  } catch (error) {
    return apiError(error);
  }
}
