// A4 export of a project report (portal refinements, section 12). The same OpsVisualReport as the preview, with the print
// rules from app/globals.css. The reference and page numbers are printed in the page margins. Only the report's owner.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessError, getCurrentUser, requirePageUser } from "@/lib/access";
import { getOwnOpsReport } from "@/lib/ops-report/reports";
import { OpsVisualReport } from "@/components/ops-report/ops-visual-report";
import { PrintButton } from "@/components/donor-update/copy-button";
import { AutoPrint } from "@/components/ops-report/auto-print";

// The tab title becomes the PDF's file name: the reference only, no names.
export async function generateMetadata({ params }: PageProps<"/ops/reports/[id]/print">) {
  const user = await getCurrentUser().catch(() => null);
  const { id } = await params;
  if (!user) return { title: "Project report" };
  const r = await getOwnOpsReport(user, id).catch(() => null);
  return { title: { absolute: r ? `${r.reference} project progress report` : "Project report" } };
}

export const dynamic = "force-dynamic";

export default async function OpsReportPrintPage({ params, searchParams }: PageProps<"/ops/reports/[id]/print">) {
  const user = await requirePageUser("OPERATIONS_MANAGER");
  const { id } = await params;
  const sp = await searchParams;
  const report = await getOwnOpsReport(user, id).catch((e) => {
    if (e instanceof AccessError) notFound();
    throw e;
  });
  const ref = report.reference.replace(/[^A-Z0-9-]/gi, "");
  return (
    <main className="report-print mx-auto w-full max-w-[52rem] space-y-6 bg-white p-4 sm:p-8 print:max-w-none print:p-0">
      {/* Page margin boxes: reference bottom left, page x of y bottom right. Reference is letters, digits and dashes only. */}
      <style>{`@media print { @page { @bottom-left { content: "Nirmaan · Internal · ${ref}"; font-size: 8pt; color: #64748b; } @bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 8pt; color: #64748b; } } }`}</style>
      {sp.print === "1" && <AutoPrint />}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <PrintButton label="Download PDF" />
        <Link href={`/ops/reports/${report.id}`} className="px-2 py-2 text-sm underline">Back to report</Link>
        <p className="w-full text-xs text-slate-500">In the print window, choose &quot;Save as PDF&quot; and A4 paper, and turn on background graphics.</p>
      </div>
      <OpsVisualReport content={report.content} mode="print" />
    </main>
  );
}
