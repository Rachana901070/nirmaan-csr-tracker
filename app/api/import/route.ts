// POST /api/import: CSV template import (S-4). Body: { csv, confirm, kind, fileProgramId? }.
// confirm false -> check every row and return the preview; nothing is saved.
// confirm true  -> check again, then import every row in one transaction, or nothing if any row fails.
// Only Partnerships import (decision ms-2); "kind" picks the projects or milestones template.
import { z } from "zod";
import { apiError, requireUser } from "@/lib/access";
import { parseJson } from "@/lib/validation";
import { checkImport, saveImport } from "@/lib/import/import";

const MAX_CSV_CHARS = 300_000; // about 500 rows of the templates, with room to spare

const importRequestSchema = z.object({
  csv: z.string({ error: "Choose a CSV file." }).min(1, { error: "Choose a CSV file." }).max(MAX_CSV_CHARS, { error: "The file is too large. Import at most 500 rows at a time." }),
  confirm: z.boolean().default(false),
  kind: z.enum(["projects", "milestones"]).default("projects"),
  // D7: program for project rows that leave vertical and program blank (and for older templates).
  fileProgramId: z.string().max(40).nullish(),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const { csv, confirm, kind, fileProgramId } = await parseJson(request, importRequestSchema);
    const check = await checkImport(user, csv, kind, { fileProgramId });
    const failed = Boolean(check.fileError) || check.rowErrors.length > 0 || !check.plan;
    if (!confirm) return Response.json({ ok: !failed, check });
    if (failed) return Response.json({ ok: false, error: "Nothing was imported. Fix the rows listed and try again.", check }, { status: 422 });
    const result = await saveImport(user, check.plan!);
    return Response.json({ ok: true, result, warnings: check.warnings }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
