// POST /api/ops-reports { allAssigned, projectIds, periodStart, periodEnd } -> generate and save an internal project report
// (portal refinements, section 9). Operations Managers only; the projects must be assigned to them (checked in
// generateOpsReport). Reads records only: no project, milestone or progress update is changed.
import { apiError, requireUser } from "@/lib/access";
import { generateOpsReport } from "@/lib/ops-report/reports";

export async function POST(request: Request) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER");
    const body = await request.json().catch(() => null);
    const { id, reference } = await generateOpsReport(user, body);
    return Response.json({ ok: true, id, reference });
  } catch (error) {
    return apiError(error);
  }
}
