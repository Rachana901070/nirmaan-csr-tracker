// Export page (T11, A2): a clean, printable donor update. Blocked until approved (TC10).
// Header always shows donor and period, so the wrong donor's update is easy to spot (E11).
// Visual reports (Partnerships refinements, section 7) print as an A4 CSR progress report: the same VisualReport as the
// draft page, with print styles from app/globals.css ("A4 donor report"). No controls, sources or audit trail print.
// Older text reports print as before.
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser, requirePageUser } from "@/lib/access";
import { formatDate, formatDateTime } from "@/lib/freshness";
import { toPlainText } from "@/lib/donor-update/plain-text";
import { DonorUpdateBody } from "@/components/donor-update/donor-update-body";
import { CopyButton, PrintButton } from "@/components/donor-update/copy-button";
import { VisualReport } from "@/components/report/visual-report";
import { asReportContent } from "@/lib/donor-update/report-types";

// The tab title becomes the file name when someone saves the page as a PDF, so it names the donor and period (Task 19f).
// Only Partnerships may see donor names, so the lookup checks the role first.
export async function generateMetadata({ params }: PageProps<"/donor-updates/[id]/print">) {
  const fallback = { title: "Donor update" };
  const user = await getCurrentUser().catch(() => null);
  if (user?.role !== "PARTNERSHIPS") return fallback;
  const { id } = await params;
  const du = await db.donorUpdate.findUnique({ where: { id }, select: { periodStart: true, periodEnd: true, donor: { select: { name: true } } } });
  if (!du) return fallback;
  return { title: { absolute: `${du.donor.name} update, ${formatDate(du.periodStart)} to ${formatDate(du.periodEnd)}` } };
}

export const dynamic = "force-dynamic";

export default async function PrintPage({ params }: PageProps<"/donor-updates/[id]/print">) {
  await requirePageUser("PARTNERSHIPS");
  const { id } = await params;
  const du = await db.donorUpdate.findUnique({
    where: { id },
    include: { donor: { select: { name: true } }, approvedBy: { select: { name: true } } },
  });
  if (!du) notFound();

  if (du.status !== "APPROVED" && du.status !== "SENT") {
    return (
      <main className="mx-auto max-w-md space-y-3 p-6">
        <h1 className="text-lg font-semibold">Approve before exporting</h1>
        <p className="text-sm">Only an approved donor update can be exported. This one is still a {du.status.toLowerCase()}.</p>
        <Link href={`/partnerships/donor-updates/${du.id}`} className="text-sm underline">
          Back to review
        </Link>
      </main>
    );
  }

  const content = asReportContent(du.content);
  if (content) {
    return (
      <main className="report-print mx-auto w-full max-w-[52rem] space-y-6 bg-white p-4 sm:p-8 print:max-w-none print:p-0">
        <div className="flex flex-wrap gap-2 print:hidden">
          <PrintButton label="Download PDF" />
          <CopyButton text={toPlainText(du.title, du.body)} />
          <Link href={`/partnerships/donor-updates/${du.id}`} className="px-2 py-2 text-sm underline">
            Back to review
          </Link>
          <p className="w-full text-xs text-slate-500">In the print window, choose &quot;Save as PDF&quot;, A4 paper, and turn on background graphics.</p>
        </div>
        <VisualReport content={content} title={du.title} mode="print" />
        <p className="text-[11px] text-slate-500">
          Approved {du.approvedAt ? formatDateTime(du.approvedAt) : ""}{du.approvedBy ? ` by ${du.approvedBy.name}` : ""}. Demo build with fictional data.
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 p-6 print:max-w-none print:p-0">
      <div className="flex flex-wrap gap-2 print:hidden">
        <PrintButton />
        <CopyButton text={toPlainText(du.title, du.body)} />
        <Link href={`/partnerships/donor-updates/${du.id}`} className="px-2 py-2 text-sm underline">
          Back to review
        </Link>
      </div>

      <header className="border-b pb-4">
        <p className="text-xs uppercase tracking-wide text-slate-500">Donor update · {du.donor.name}</p>
        <h1 className="mt-1 text-2xl font-semibold">{du.title}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Reporting period {formatDate(du.periodStart)} to {formatDate(du.periodEnd)}
        </p>
      </header>

      <DonorUpdateBody body={du.body} />

      <footer className="border-t pt-3 text-xs text-slate-500">
        Prepared from Nirmaan&apos;s project record. Approved {du.approvedAt ? formatDateTime(du.approvedAt) : ""}
        {du.approvedBy ? ` by ${du.approvedBy.name}` : ""}. Demo build with fictional data.
      </footer>
    </main>
  );
}
