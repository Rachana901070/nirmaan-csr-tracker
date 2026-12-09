// Project reports (portal refinements, section 9) for Operations Managers: generate an internal progress report for one,
// several or all of your projects, and reopen reports you made. Only your own projects and your own reports are listed;
// the API and every report page check the same rules again on the server.
import Link from "next/link";
import { requirePageUser } from "@/lib/access";
import { localDateKey, formatDate, formatDateTime } from "@/lib/freshness";
import { assignedProjects, listOwnOpsReports } from "@/lib/ops-report/reports";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { AccordionSection } from "@/components/ui/accordion-section";
import { Pagination } from "@/components/ui/pagination";
import { OpsReportForm } from "@/components/ops-report/ops-report-form";
import { IconBarChart, IconChevronRight, IconFileText, IconPlus } from "@/components/ui/icons";

export const metadata = { title: "Project reports" };
export const dynamic = "force-dynamic";

const PAGE = 15;

export default async function OpsReportsPage({ searchParams }: PageProps<"/ops/reports">) {
  const user = await requirePageUser("OPERATIONS_MANAGER");
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1);
  const preselect = typeof sp.project === "string" ? sp.project.slice(0, 80) : undefined;
  const [projects, list] = await Promise.all([assignedProjects(user.id), listOwnOpsReports(user.id, PAGE, (page - 1) * PAGE)]);
  const pages = Math.max(1, Math.ceil(list.total / PAGE));

  return (
    <AppShell user={user} width="default">
      <div className="space-y-5">
        <PageHeader icon={<IconBarChart size={22} />} title="Project reports" description="Internal progress reports with source evidence." />

        <AccordionSection id="new-report" title="New report" icon={<IconPlus size={18} />} defaultOpen={page === 1} bodyClassName="px-4 pb-5 pt-4">
          <OpsReportForm
            today={localDateKey(new Date())}
            preselect={preselect}
            projects={projects.map((p) => ({ id: p.id, name: p.name, vertical: p.vertical, program: p.program, location: p.location, state: p.state, milestones: p.milestones }))}
          />
        </AccordionSection>

        <AccordionSection id="my-reports" title="My reports" icon={<IconFileText size={18} />} count={list.total} defaultOpen bodyClassName="p-0">
          {list.rows.length === 0 ? (
            <p className="px-4 py-4 text-body text-slate-600">No reports yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {list.rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/ops/reports/${r.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50">
                    <span className="min-w-0 flex-1">
                      <span className="block text-item font-medium break-words text-slate-900">
                        {r.allAssigned ? "All my projects" : r.projects.length === 1 ? r.projects[0] : `${r.projects.length} projects`}
                      </span>
                      <span className="block text-meta text-slate-500">
                        {formatDate(r.periodStart)} to {formatDate(r.periodEnd)} · generated {formatDateTime(r.generatedAt)} · <span className="font-mono">{r.reference}</span>
                      </span>
                    </span>
                    {r.percent !== null && <span className="shrink-0 text-meta tabular-nums text-slate-600">{r.percent}% complete</span>}
                    <IconChevronRight size={16} className="shrink-0 text-slate-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {pages > 1 && <div className="border-t border-slate-100 px-4 py-3"><Pagination page={page} pages={pages} href={(n) => `/ops/reports?page=${n}#my-reports`} /></div>}
        </AccordionSection>
      </div>
    </AppShell>
  );
}
