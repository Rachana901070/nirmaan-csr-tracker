
// GET /api/status?projectId=&donorId= : latest status per milestone for any signed-in role (API plan).
import { apiError, requireUser } from "@/lib/access";
import { getMilestoneStatuses, summarise } from "@/lib/status";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireUser();
    const params = new URL(request.url).searchParams;
    const rows = await getMilestoneStatuses({
      projectId: params.get("projectId") || undefined,
      donorId: params.get("donorId") || undefined,
    });
    return Response.json({ ok: true, summary: summarise(rows), milestones: rows });
  } catch (error) {
    return apiError(error);
  }
}
