// GET /api/ops/milestones: the signed-in Operations Manager's own milestones, due soonest first,
// each with its latest status and freshness (API plan, Step 8). The Ops home page uses the same helper.
import { apiError, requireUser } from "@/lib/access";
import { getMilestoneStatuses, sortForOpsHome } from "@/lib/status";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser("OPERATIONS_MANAGER");
    const rows = sortForOpsHome(await getMilestoneStatuses({ operationsManagerId: user.id }));
    return Response.json({ ok: true, milestones: rows });
  } catch (error) {
    return apiError(error);
  }
}
