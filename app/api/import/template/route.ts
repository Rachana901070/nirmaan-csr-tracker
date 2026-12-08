// GET /api/import/template: downloads the CSV template for the current role (A14), with two example rows.
import { apiError, requireUser } from "@/lib/access";
import { importKindFor } from "@/lib/import/import";
import { TEMPLATES } from "@/lib/import/templates";
import { toCsvLine } from "@/lib/import/csv";

export async function GET() {
  try {
    const user = await requireUser("PARTNERSHIPS", "OPERATIONS_MANAGER");
    const t = TEMPLATES[importKindFor(user)];
    const body = [t.columns, ...t.example].map(toCsvLine).join("\r\n") + "\r\n";
    return new Response(body, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${t.fileName}"` },
    });
  } catch (error) {
    return apiError(error);
  }
}
