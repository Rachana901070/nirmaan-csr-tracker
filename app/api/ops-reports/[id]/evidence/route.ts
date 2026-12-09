// GET /api/ops-reports/:id/evidence -> the source evidence workbook (.xlsx) of one report (portal refinements, section 11).
// Only the manager who generated the report; anyone else gets 404. Built from the frozen snapshot, so it always matches
// the visual report with the same reference.
import { apiError, requireUser } from "@/lib/access";
import { evidenceFileName, getOwnOpsReport } from "@/lib/ops-report/reports";
import { evidenceWorkbook } from "@/lib/ops-report/xlsx";

export async function GET(_request: Request, ctx: RouteContext<"/api/ops-reports/[id]/evidence">) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    const report = await getOwnOpsReport(user, id);
    const bytes = evidenceWorkbook(report.evidence, report.generatedAt);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${evidenceFileName(report.reference)}"`,
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
