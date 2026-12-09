// GET /api/import/template?kind=projects|milestones: downloads a CSV template with two example rows (Partnerships only, ms-2).
import { apiError, requireUser } from "@/lib/access";
import { importKindFor } from "@/lib/import/import";
import { TEMPLATES } from "@/lib/import/templates";
import { toCsvLine } from "@/lib/import/csv";

export async function GET(request: Request) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const t = TEMPLATES[importKindFor(user, new URL(request.url).searchParams.get("kind"))];
    const body = [t.columns, ...t.example].map(toCsvLine).join("\r\n") + "\r\n";
    return new Response(body, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${t.fileName}"` },
    });
  } catch (error) {
    return apiError(error);
  }
}
