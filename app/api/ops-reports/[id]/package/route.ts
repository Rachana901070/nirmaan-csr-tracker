// GET /api/ops-reports/:id/package -> a ZIP with the evidence workbook, the photos shown in the report and a README
// (portal refinements, section 12). Only the manager who generated the report.
// Photos: only the ones the frozen report shows, and only if, right now, the photo still exists, its consent is confirmed
// and this manager may still see it. A photo removed since is left out (and the README says so), so the package can never
// bring back removed or restricted evidence. Files are the stored, cleaned copies (re-encoded, no location data); storage
// keys and URLs are never included.
// The visual PDF is made by the browser (Download Visual Report), so it is not inside the ZIP.
import { apiError, requireUser } from "@/lib/access";
import { canViewEvidence, findEvidence } from "@/lib/evidence/evidence";
import { readStoredFile } from "@/lib/evidence/storage";
import { db } from "@/lib/db";
import { getOwnOpsReport, evidenceFileName, packageFileName } from "@/lib/ops-report/reports";
import { evidenceWorkbook } from "@/lib/ops-report/xlsx";
import { localStamp } from "@/lib/ops-report/build";
import { zip, type ZipEntry } from "@/lib/zip";

export async function GET(_request: Request, ctx: RouteContext<"/api/ops-reports/[id]/package">) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    const report = await getOwnOpsReport(user, id);
    const c = report.content;
    const entries: ZipEntry[] = [{ name: evidenceFileName(report.reference), data: evidenceWorkbook(report.evidence, report.generatedAt), date: report.generatedAt }];
    const included: string[] = [];
    const left: string[] = [];
    for (const p of c.projects) {
      for (const ph of p.photos) {
        const ev = await findEvidence(ph.id);
        const consent = ev ? (await db.evidence.findUnique({ where: { id: ph.id }, select: { consentConfirmed: true } }))?.consentConfirmed : false;
        const file = ev && consent && canViewEvidence(user, ev.progressUpdate.milestone.project.operationsManagerId) ? await readStoredFile(ev.fileUrl) : null;
        if (file) {
          entries.push({ name: `photos/${ph.id}.jpg`, data: file.bytes });
          included.push(`photos/${ph.id}.jpg  ${p.name}: ${ph.caption} (${ph.recordedOn})`);
        } else {
          left.push(`${ph.id}  ${p.name}: no longer available (removed, or no longer permitted)`);
        }
      }
    }
    const readme = [
      `Nirmaan CSR Portal: internal project progress report package`,
      ``,
      `Report reference: ${report.reference}`,
      `Prepared by: ${c.ownerName}`,
      `Projects: ${c.projects.map((p) => p.name).join("; ")}`,
      `Reporting period: ${c.periodStart} to ${c.periodEnd}`,
      `Statuses as of: ${c.asOf}`,
      `Data cutoff: ${localStamp(new Date(c.dataCutoff))} (India time)`,
      `Package made: ${localStamp(new Date())} (India time)`,
      ``,
      `Contents`,
      `- ${evidenceFileName(report.reference)}: the recorded source data the report was built from.`,
      ...(included.length ? included.map((l) => `- ${l}`) : ["- No photos."]),
      ...(left.length ? ["", "Photos shown in the report but not included now:", ...left.map((l) => `- ${l}`)] : []),
      ``,
      `The visual report (PDF) is downloaded separately from the report page; it carries the same reference.`,
      `This package is a copy of what was recorded in the portal. It is not independent verification of field activity.`,
      `Internal document. Do not share outside Nirmaan.`,
    ].join("\r\n");
    entries.unshift({ name: "README.txt", data: readme });
    const bytes = zip(entries);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${packageFileName(report.reference)}"`,
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
