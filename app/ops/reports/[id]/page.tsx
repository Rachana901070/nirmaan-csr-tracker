// One project report (portal refinements, section 12): the on-screen preview with its downloads. Only the manager who
// generated it can open it; anyone else sees "not found". Everything shown comes from the frozen snapshot.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessError, requirePageUser } from "@/lib/access";
import { formatDateTime } from "@/lib/freshness";
import { getOwnOpsReport } from "@/lib/ops-report/reports";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { OpsVisualReport } from "@/components/ops-report/ops-visual-report";
import { IconBarChart, IconDownload, IconFileText, IconPlus, IconTable } from "@/components/ui/icons";

export const metadata = { title: "Project report" };
export const dynamic = "force-dynamic";

export default async function OpsReportPage({ params }: PageProps<"/ops/reports/[id]">) {
  const user = await requirePageUser("OPERATIONS_MANAGER");
  const { id } = await params;
  const report = await getOwnOpsReport(user, id).catch((e) => {
    if (e instanceof AccessError) notFound();
    throw e;
  });
  const c = report.content;
  const primary = "inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-label font-medium text-white shadow-sm transition-colors hover:bg-brand-strong";
  const secondary = "inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-label font-medium text-slate-800 shadow-sm transition-colors hover:bg-slate-50";

  return (
    <AppShell user={user} width="default" active="/ops/reports">
      <div className="space-y-5">
        <PageHeader
          back={{ href: "/ops/reports", label: "Back to reports" }}
          icon={<IconBarChart size={22} />}
          eyebrow={<span className="font-mono normal-case tracking-normal">{report.reference}</span>}
          title="Project progress report"
          description={`Generated ${formatDateTime(report.generatedAt)}. Internal: not for donors.`}
          actions={
            <>
              <a href={`/ops/reports/${report.id}/print?print=1`} target="_blank" rel="noopener" className={primary}>
                <IconFileText size={16} /> Download visual report (PDF)
              </a>
              <a href={`/api/ops-reports/${report.id}/evidence`} className={secondary} download>
                <IconTable size={16} /> Download source evidence (Excel)
              </a>
              <a href={`/api/ops-reports/${report.id}/package`} className={secondary} download>
                <IconDownload size={16} /> Download report package
              </a>
            </>
          }
        />
        <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-card sm:p-6">
          <OpsVisualReport content={c} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/ops/reports#new-report" className={secondary}><IconPlus size={16} /> Generate another report</Link>
          <Link href="/ops/reports" className="px-2 py-2 text-label font-medium text-brand-strong underline underline-offset-4">Back to reports</Link>
        </div>
      </div>
    </AppShell>
  );
}
